package com.pitwall.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.util.retry.Retry;

import java.net.URI;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Driver grid and driver profiles, assembled from live sources only:
 * Jolpica (standings, results, career totals), OpenF1 (headshots, team colours,
 * race numbers) and Wikipedia (biography summary). Nothing is hardcoded.
 */
@Service
public class DriverService {

  private static final Logger log = LoggerFactory.getLogger(DriverService.class);
  private static final long GRID_TTL_MS = 10 * 60 * 1000;          // 10 minutes
  private static final long GRID_RETRY_TTL_MS = 60 * 1000;          // retry OpenF1 soon if it failed
  private static final long SEASON_TTL_MS = 15 * 60 * 1000;        // 15 minutes
  private static final long CAREER_TTL_MS = 6 * 60 * 60 * 1000;    // 6 hours
  // Jolpica allows a few requests per second; keep fan-out small.
  private static final int JOLPICA_CONCURRENCY = 2;

  private final WebClient jolpica;
  private final WebClient wikipedia;
  private final StandingsService standingsService;
  private final OpenF1Service openF1Service;
  private final ObjectMapper objectMapper = new ObjectMapper();

  private volatile Cached<Map<String, Object>> gridCache;
  private final Map<String, Cached<List<Map<String, Object>>>> seasonCache = new ConcurrentHashMap<>();
  private final Map<String, Cached<Map<String, Object>>> careerCache = new ConcurrentHashMap<>();
  private final Map<String, Cached<Map<String, Object>>> bioCache = new ConcurrentHashMap<>();

  private record Cached<T>(T value, long at, long ttl) {
    boolean fresh() {
      return System.currentTimeMillis() - at < ttl;
    }
  }

  public DriverService(WebClient.Builder builder, StandingsService standingsService, OpenF1Service openF1Service) {
    this.jolpica = builder.clone().baseUrl("https://api.jolpi.ca/ergast/f1").build();
    // Wikipedia asks API clients to identify themselves.
    this.wikipedia = builder.clone().defaultHeader("User-Agent", "PitWall-F1-Dashboard/1.0").build();
    this.standingsService = standingsService;
    this.openF1Service = openF1Service;
  }

  // ---------------------------------------------------------------- grid

  /** { season, round, drivers: [...] } ordered by championship position. */
  public Mono<Map<String, Object>> getGrid() {
    Cached<Map<String, Object>> cached = gridCache;
    if (cached != null && cached.fresh()) {
      return Mono.just(cached.value());
    }

    return Mono.zip(standingsService.getDriverStandings(), latestOpenF1Drivers())
      .map(tuple -> {
        List<JsonNode> openF1Drivers = tuple.getT2();
        Map<String, Object> grid = buildGrid(tuple.getT1(), openF1Drivers);
        // Without OpenF1 there are no headshots or colours: try again soon rather than in 10 minutes.
        long ttl = openF1Drivers.isEmpty() ? GRID_RETRY_TTL_MS : GRID_TTL_MS;
        gridCache = new Cached<>(grid, System.currentTimeMillis(), ttl);
        return grid;
      })
      .onErrorResume(error -> {
        log.error("Failed to build driver grid: {}", error.getMessage());
        return cached != null ? Mono.just(cached.value()) : Mono.error(error);
      });
  }

  @SuppressWarnings("unchecked")
  private Map<String, Object> buildGrid(Map<String, Object> standings, List<JsonNode> openF1Drivers) {
    Map<String, JsonNode> byCode = new HashMap<>();
    Map<Integer, JsonNode> byNumber = new HashMap<>();
    for (JsonNode d : openF1Drivers) {
      String code = d.path("name_acronym").asText("");
      if (!code.isEmpty()) byCode.put(code, d);
      if (d.hasNonNull("driver_number")) byNumber.put(d.path("driver_number").asInt(), d);
    }

    List<Map<String, Object>> drivers = new ArrayList<>();
    for (Map<String, Object> s : (List<Map<String, Object>>) standings.getOrDefault("drivers", List.of())) {
      String code = String.valueOf(s.getOrDefault("code", ""));
      int permanentNumber = s.get("driverNumber") instanceof Integer n ? n : 0;
      // Match on the three-letter code first: a champion may race #1 instead of
      // their permanent number.
      JsonNode live = byCode.containsKey(code) ? byCode.get(code) : byNumber.get(permanentNumber);

      Map<String, Object> driver = new LinkedHashMap<>();
      driver.put("driverId", s.get("driverId"));
      driver.put("code", code);
      driver.put("number", live != null && live.hasNonNull("driver_number") ? live.path("driver_number").asInt() : permanentNumber);
      driver.put("permanentNumber", permanentNumber);
      driver.put("givenName", s.get("givenName"));
      driver.put("familyName", s.get("familyName"));
      driver.put("nationality", s.get("nationality"));
      driver.put("dateOfBirth", s.get("dateOfBirth"));
      driver.put("wikiUrl", s.get("wikiUrl"));
      driver.put("position", s.get("position"));
      driver.put("points", s.get("points"));
      driver.put("wins", s.get("wins"));
      driver.put("constructorId", s.get("constructorId"));
      driver.put("constructorName", s.get("constructorName"));
      driver.put("headshotUrl", live != null ? textOrNull(live, "headshot_url") : null);
      String colour = live != null ? textOrNull(live, "team_colour") : null;
      driver.put("teamColour", colour != null ? "#" + colour : null);
      drivers.add(driver);
    }

    Map<String, Object> grid = new LinkedHashMap<>();
    grid.put("season", standings.get("season"));
    grid.put("round", standings.get("round"));
    grid.put("drivers", drivers);
    return grid;
  }

  /** Last OpenF1 driver list that came back non-empty, reused when OpenF1 is down or rate-limiting. */
  private volatile List<JsonNode> lastOpenF1Drivers = List.of();

  private Mono<List<JsonNode>> latestOpenF1Drivers() {
    return openF1Service.getLatestSession()
      .flatMap(json -> {
        try {
          JsonNode sessions = objectMapper.readTree(json);
          if (!sessions.isArray() || sessions.isEmpty()) return Mono.just(List.<JsonNode>of());
          String key = sessions.get(0).path("session_key").asText();
          return openF1Service.getDriversForSession(key).map(this::toList);
        } catch (Exception e) {
          return Mono.just(List.<JsonNode>of());
        }
      })
      .doOnNext(list -> {
        if (!list.isEmpty()) lastOpenF1Drivers = list;
      })
      // Headshots and colours are optional: never fail the grid over them.
      .onErrorReturn(List.of())
      .map(list -> list.isEmpty() ? lastOpenF1Drivers : list);
  }

  // ------------------------------------------------------------- profile

  /**
   * Profile for a driver given their driverId, code or car number.
   * Empty if the driver is not on the current grid.
   */
  @SuppressWarnings("unchecked")
  public Mono<Map<String, Object>> getProfile(String key) {
    return getGrid().flatMap(grid -> {
      List<Map<String, Object>> drivers = (List<Map<String, Object>>) grid.get("drivers");
      Map<String, Object> driver = findDriver(drivers, key);
      if (driver == null) return Mono.empty();

      String driverId = String.valueOf(driver.get("driverId"));
      String season = String.valueOf(grid.get("season"));

      return Mono.zip(
          seasonResults(season, driverId),
          career(driverId),
          biography(String.valueOf(driver.getOrDefault("wikiUrl", "")))
        )
        .map(tuple -> {
          Map<String, Object> profile = new LinkedHashMap<>();
          profile.put("season", grid.get("season"));
          profile.put("round", grid.get("round"));
          profile.put("driver", driver);
          profile.put("results", tuple.getT1());
          profile.put("career", tuple.getT2());
          profile.put("bio", tuple.getT3());
          return profile;
        });
    });
  }

  private Map<String, Object> findDriver(List<Map<String, Object>> drivers, String key) {
    String k = key.trim().toLowerCase();
    for (Map<String, Object> d : drivers) {
      if (k.equals(String.valueOf(d.get("driverId")).toLowerCase())
        || k.equals(String.valueOf(d.get("code")).toLowerCase())
        || k.equals(String.valueOf(d.get("number")))
        || k.equals(String.valueOf(d.get("permanentNumber")))) {
        return d;
      }
    }
    return null;
  }

  /** One row per round: qualifying, grid, finish, status, race + sprint points. */
  private Mono<List<Map<String, Object>>> seasonResults(String season, String driverId) {
    String cacheKey = season + "/" + driverId;
    Cached<List<Map<String, Object>>> cached = seasonCache.get(cacheKey);
    if (cached != null && cached.fresh()) return Mono.just(cached.value());

    String base = "/" + season + "/drivers/" + driverId;
    return Flux.just(base + "/results.json?limit=100", base + "/qualifying.json?limit=100", base + "/sprint.json?limit=100")
      .flatMapSequential(path -> jolpicaGet(path).onErrorReturn("{}"), JOLPICA_CONCURRENCY)
      .collectList()
      .map(bodies -> mergeSeason(bodies.get(0), bodies.get(1), bodies.get(2)))
      .doOnNext(rows -> seasonCache.put(cacheKey, new Cached<>(rows, System.currentTimeMillis(), SEASON_TTL_MS)))
      .onErrorResume(e -> {
        log.error("Failed to load {} season results for {}: {}", season, driverId, e.getMessage());
        return Mono.just(cached != null ? cached.value() : List.of());
      });
  }

  private List<Map<String, Object>> mergeSeason(String resultsJson, String qualifyingJson, String sprintJson) {
    Map<Integer, Map<String, Object>> rounds = new TreeMap<>();

    for (JsonNode race : races(resultsJson)) {
      JsonNode r = race.path("Results").path(0);
      Map<String, Object> row = roundRow(rounds, race);
      row.put("grid", intOrNull(r, "grid"));
      row.put("position", intOrNull(r, "position"));
      row.put("positionText", r.path("positionText").asText(""));
      row.put("status", r.path("status").asText(""));
      row.put("points", r.path("points").asDouble(0));
      row.put("laps", intOrNull(r, "laps"));
      row.put("fastestLapRank", intOrNull(r.path("FastestLap"), "rank"));
      row.put("constructorName", r.path("Constructor").path("name").asText(""));
    }
    for (JsonNode race : races(qualifyingJson)) {
      JsonNode q = race.path("QualifyingResults").path(0);
      roundRow(rounds, race).put("qualifying", intOrNull(q, "position"));
    }
    for (JsonNode race : races(sprintJson)) {
      JsonNode sp = race.path("SprintResults").path(0);
      Map<String, Object> row = roundRow(rounds, race);
      row.put("sprintPosition", intOrNull(sp, "position"));
      row.put("sprintPoints", sp.path("points").asDouble(0));
    }
    return new ArrayList<>(rounds.values());
  }

  private Map<String, Object> roundRow(Map<Integer, Map<String, Object>> rounds, JsonNode race) {
    int round = race.path("round").asInt();
    return rounds.computeIfAbsent(round, r -> {
      Map<String, Object> row = new LinkedHashMap<>();
      row.put("round", r);
      row.put("raceName", race.path("raceName").asText(""));
      row.put("country", race.path("Circuit").path("Location").path("country").asText(""));
      row.put("date", race.path("date").asText(""));
      return row;
    });
  }

  /** Career totals that Jolpica can answer with a count. */
  private Mono<Map<String, Object>> career(String driverId) {
    Cached<Map<String, Object>> cached = careerCache.get(driverId);
    if (cached != null && cached.fresh()) return Mono.just(cached.value());

    String base = "/drivers/" + driverId;
    List<String> paths = List.of(
      base + "/results.json?limit=1",          // starts
      base + "/results/1.json?limit=1",        // wins
      base + "/results/2.json?limit=1",        // P2 finishes
      base + "/results/3.json?limit=1",        // P3 finishes
      base + "/qualifying/1.json?limit=1",     // poles
      base + "/seasons.json?limit=100",        // seasons raced
      base + "/constructors.json?limit=100"    // teams driven for
    );

    return Flux.fromIterable(paths)
      .flatMapSequential(this::jolpicaGet, JOLPICA_CONCURRENCY)
      .collectList()
      .map(bodies -> {
        Map<String, Object> career = new LinkedHashMap<>();
        int wins = total(bodies.get(1));
        career.put("starts", total(bodies.get(0)));
        career.put("wins", wins);
        career.put("podiums", wins + total(bodies.get(2)) + total(bodies.get(3)));
        career.put("poles", total(bodies.get(4)));

        List<String> seasons = new ArrayList<>();
        readTree(bodies.get(5)).path("MRData").path("SeasonTable").path("Seasons")
          .forEach(s -> seasons.add(s.path("season").asText()));
        career.put("seasons", seasons);

        List<String> teams = new ArrayList<>();
        readTree(bodies.get(6)).path("MRData").path("ConstructorTable").path("Constructors")
          .forEach(c -> teams.add(c.path("name").asText()));
        career.put("teams", teams);
        return career;
      })
      .doOnNext(c -> careerCache.put(driverId, new Cached<>(c, System.currentTimeMillis(), CAREER_TTL_MS)))
      .onErrorResume(e -> {
        log.error("Failed to load career for {}: {}", driverId, e.getMessage());
        return Mono.just(cached != null ? cached.value() : Map.of());
      });
  }

  /** Wikipedia page summary for the driver's article: description + extract. */
  private Mono<Map<String, Object>> biography(String wikiUrl) {
    int slash = wikiUrl.lastIndexOf("/wiki/");
    if (slash < 0) return Mono.just(Map.of());
    String title = wikiUrl.substring(slash + "/wiki/".length());

    Cached<Map<String, Object>> cached = bioCache.get(title);
    if (cached != null && cached.fresh()) return Mono.just(cached.value());

    return wikipedia.get()
      // The title is already URL-encoded in Jolpica's link; don't encode it twice.
      .uri(URI.create("https://en.wikipedia.org/api/rest_v1/page/summary/" + title))
      .retrieve()
      .bodyToMono(String.class)
      .timeout(Duration.ofSeconds(10))
      .map(json -> {
        JsonNode node = readTree(json);
        Map<String, Object> bio = new LinkedHashMap<>();
        bio.put("description", textOrNull(node, "description"));
        bio.put("extract", textOrNull(node, "extract"));
        bio.put("url", node.path("content_urls").path("desktop").path("page").asText(wikiUrl));
        return (Map<String, Object>) bio;
      })
      .doOnNext(bio -> bioCache.put(title, new Cached<>(bio, System.currentTimeMillis(), CAREER_TTL_MS)))
      .onErrorResume(e -> {
        log.warn("No Wikipedia summary for {}: {}", title, e.getMessage());
        return Mono.just(cached != null ? cached.value() : Map.of());
      });
  }

  // ------------------------------------------------------------- helpers

  private Mono<String> jolpicaGet(String path) {
    return jolpica.get()
      .uri(path)
      .retrieve()
      .bodyToMono(String.class)
      .timeout(Duration.ofSeconds(15))
      // Back off on rate limiting (429) and transient failures.
      .retryWhen(Retry.backoff(2, Duration.ofSeconds(1)));
  }

  private List<JsonNode> races(String json) {
    List<JsonNode> list = new ArrayList<>();
    readTree(json).path("MRData").path("RaceTable").path("Races").forEach(list::add);
    return list;
  }

  private int total(String json) {
    return readTree(json).path("MRData").path("total").asInt(0);
  }

  private List<JsonNode> toList(String json) {
    List<JsonNode> list = new ArrayList<>();
    readTree(json).forEach(list::add);
    return list;
  }

  private JsonNode readTree(String json) {
    try {
      return objectMapper.readTree(json == null ? "{}" : json);
    } catch (Exception e) {
      return objectMapper.createObjectNode();
    }
  }

  private static String textOrNull(JsonNode node, String field) {
    JsonNode v = node.path(field);
    return v.isMissingNode() || v.isNull() || v.asText().isEmpty() ? null : v.asText();
  }

  private static Integer intOrNull(JsonNode node, String field) {
    JsonNode v = node.path(field);
    if (v.isMissingNode() || v.isNull()) return null;
    try {
      return Integer.parseInt(v.asText());
    } catch (NumberFormatException e) {
      return null;
    }
  }
}
