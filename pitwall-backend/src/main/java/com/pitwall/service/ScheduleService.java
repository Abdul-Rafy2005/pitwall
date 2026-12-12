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

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Season calendar and results from the Jolpica (Ergast-compatible) API.
 * Everything the UI shows about the calendar comes from here, so the
 * frontend holds no hardcoded season data.
 */
@Service
public class ScheduleService {

  private static final Logger log = LoggerFactory.getLogger(ScheduleService.class);
  private static final long CACHE_DURATION_MS = 15 * 60 * 1000; // 15 minutes
  // A race counts as finished this long after lights out.
  private static final Duration RACE_DURATION = Duration.ofHours(3);

  private final WebClient webClient;
  private final ObjectMapper objectMapper = new ObjectMapper();
  private final Map<String, Cached<Season>> seasonCache = new ConcurrentHashMap<>();
  private final Map<String, Cached<Map<Integer, List<Map<String, Object>>>>> podiumCache = new ConcurrentHashMap<>();

  private record Cached<T>(T value, long at) {
    boolean fresh() {
      return System.currentTimeMillis() - at < CACHE_DURATION_MS;
    }
  }

  /** One season: its year (null if unknown) and its races in round order. */
  public record Season(Integer season, List<Map<String, Object>> races) {}

  public ScheduleService(WebClient.Builder builder) {
    this.webClient = builder.baseUrl("https://api.jolpi.ca/ergast/f1").build();
  }

  public Mono<List<Map<String, Object>>> getCurrentSeasonSchedule() {
    return getSeason("current").map(Season::races);
  }

  /**
   * The season to show plus, once it is over, the next one.
   * Shape: { season, races, podiums: {round: [P1,P2,P3]}, seasonComplete, nextSeason: {season, races} | null }
   */
  public Mono<Map<String, Object>> getOverview() {
    return getSeason("current").flatMap(current -> {
      // Early in a new year Jolpica's "current" can be an empty season with no
      // published calendar: show last season as complete and this one as next.
      if (current.races().isEmpty() && current.season() != null) {
        return getSeason(String.valueOf(current.season() - 1))
          .flatMap(previous -> buildOverview(previous, current));
      }
      if (isSeasonComplete(current) && current.season() != null) {
        return getSeason(String.valueOf(current.season() + 1))
          .flatMap(next -> buildOverview(current, next));
      }
      return buildOverview(current, null);
    });
  }

  private Mono<Map<String, Object>> buildOverview(Season season, Season next) {
    Mono<Map<Integer, List<Map<String, Object>>>> podiums = season.season() == null
      ? Mono.just(Map.of())
      : getPodiums(String.valueOf(season.season()));

    return podiums.map(podiumMap -> {
      Map<String, Object> overview = new LinkedHashMap<>();
      overview.put("season", season.season());
      overview.put("races", season.races());
      overview.put("podiums", podiumMap);
      overview.put("seasonComplete", isSeasonComplete(season));
      if (next != null) {
        Map<String, Object> nextSeason = new LinkedHashMap<>();
        nextSeason.put("season", next.season());
        nextSeason.put("races", next.races());
        overview.put("nextSeason", nextSeason);
      } else {
        overview.put("nextSeason", null);
      }
      return overview;
    });
  }

  private boolean isSeasonComplete(Season season) {
    if (season.races().isEmpty()) {
      return false;
    }
    Object lastRaceUtc = season.races().get(season.races().size() - 1).get("raceUTC");
    if (lastRaceUtc == null) {
      return false;
    }
    try {
      return Instant.now().isAfter(Instant.parse(lastRaceUtc.toString()).plus(RACE_DURATION));
    } catch (Exception e) {
      return false;
    }
  }

  public Mono<Season> getSeason(String season) {
    Cached<Season> cached = seasonCache.get(season);
    if (cached != null && cached.fresh()) {
      return Mono.just(cached.value());
    }

    return webClient.get()
      .uri("/" + season + ".json")
      .retrieve()
      .bodyToMono(String.class)
      .timeout(Duration.ofSeconds(15))
      .retryWhen(Retry.fixedDelay(2, Duration.ofSeconds(1)))
      .map(this::parseSchedule)
      .doOnNext(parsed -> {
        seasonCache.put(season, new Cached<>(parsed, System.currentTimeMillis()));
        log.info("Fetched and cached {} races for season {}", parsed.races().size(), season);
      })
      .onErrorResume(error -> {
        log.error("Failed to fetch {} schedule from Jolpica: {}", season, error.getMessage());
        // Serve stale data rather than nothing.
        return Mono.just(cached != null ? cached.value() : new Season(null, List.of()));
      });
  }

  /** Top three of every finished round, keyed by round number. */
  public Mono<Map<Integer, List<Map<String, Object>>>> getPodiums(String season) {
    Cached<Map<Integer, List<Map<String, Object>>>> cached = podiumCache.get(season);
    if (cached != null && cached.fresh()) {
      return Mono.just(cached.value());
    }

    return Flux.range(1, 3)
      .flatMap(position -> webClient.get()
        .uri("/" + season + "/results/" + position + ".json?limit=100")
        .retrieve()
        .bodyToMono(String.class)
        .timeout(Duration.ofSeconds(15))
        .retryWhen(Retry.fixedDelay(1, Duration.ofSeconds(1))))
      .collectList()
      .map(this::parsePodiums)
      .doOnNext(podiums -> podiumCache.put(season, new Cached<>(podiums, System.currentTimeMillis())))
      .onErrorResume(error -> {
        log.error("Failed to fetch {} podiums from Jolpica: {}", season, error.getMessage());
        return Mono.just(cached != null ? cached.value() : Map.of());
      });
  }

  private Map<Integer, List<Map<String, Object>>> parsePodiums(List<String> responses) {
    Map<Integer, List<Map<String, Object>>> byRound = new TreeMap<>();
    for (String response : responses) {
      try {
        JsonNode races = objectMapper.readTree(response).path("MRData").path("RaceTable").path("Races");
        for (JsonNode race : races) {
          int round = race.path("round").asInt(0);
          for (JsonNode result : race.path("Results")) {
            JsonNode driver = result.path("Driver");
            JsonNode constructor = result.path("Constructor");
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("position", result.path("position").asInt(0));
            entry.put("code", driver.path("code").asText(""));
            entry.put("givenName", driver.path("givenName").asText(""));
            entry.put("familyName", driver.path("familyName").asText(""));
            entry.put("constructorId", constructor.path("constructorId").asText(""));
            entry.put("constructorName", constructor.path("name").asText(""));
            byRound.computeIfAbsent(round, r -> new ArrayList<>()).add(entry);
          }
        }
      } catch (Exception e) {
        log.error("Failed to parse podium payload: {}", e.getMessage());
      }
    }
    byRound.values().forEach(list -> list.sort((a, b) ->
      Integer.compare((int) a.get("position"), (int) b.get("position"))));
    return byRound;
  }

  private Season parseSchedule(String response) {
    List<Map<String, Object>> races = new ArrayList<>();
    Integer seasonYear = null;
    try {
      JsonNode raceTable = objectMapper.readTree(response).path("MRData").path("RaceTable");
      if (raceTable.hasNonNull("season")) {
        seasonYear = raceTable.path("season").asInt();
      }
      JsonNode racesNode = raceTable.path("Races");

      if (!racesNode.isArray()) {
        return new Season(seasonYear, races);
      }

      for (JsonNode raceNode : racesNode) {
        Map<String, Object> race = new HashMap<>();

        String raceDate = raceNode.path("date").asText("");
        String raceTime = raceNode.path("time").asText("00:00:00Z");
        String qualifyingDate = raceNode.path("Qualifying").path("date").asText("");
        String qualifyingTime = raceNode.path("Qualifying").path("time").asText("00:00:00Z");

        JsonNode location = raceNode.path("Circuit").path("Location");
        String country = location.path("country").asText("");

        race.put("season", raceNode.path("season").asInt(seasonYear == null ? 0 : seasonYear));
        race.put("round", raceNode.path("round").asInt(0));
        race.put("country", country);
        race.put("flag", resolveCountryFlag(country));
        race.put("raceName", raceNode.path("raceName").asText("Grand Prix"));
        race.put("circuit", raceNode.path("Circuit").path("circuitName").asText("Unknown Circuit"));
        race.put("city", location.path("locality").asText("Unknown City"));
        race.put("qualifyingUTC", qualifyingDate.isEmpty() ? null : (qualifyingDate + "T" + qualifyingTime));
        race.put("raceUTC", raceDate.isEmpty() ? null : (raceDate + "T" + raceTime));
        race.put("sprint", raceNode.has("Sprint"));

        races.add(race);
      }
    } catch (Exception e) {
      log.error("Failed to parse schedule payload: {}", e.getMessage());
    }

    return new Season(seasonYear, races);
  }

  private String resolveCountryFlag(String country) {
    return switch (country.toLowerCase()) {
      case "australia" -> "🇦🇺";
      case "china" -> "🇨🇳";
      case "japan" -> "🇯🇵";
      case "bahrain" -> "🇧🇭";
      case "saudi arabia" -> "🇸🇦";
      case "united states", "usa" -> "🇺🇸";
      case "canada" -> "🇨🇦";
      case "monaco" -> "🇲🇨";
      case "spain" -> "🇪🇸";
      case "austria" -> "🇦🇹";
      case "united kingdom", "great britain", "uk" -> "🇬🇧";
      case "belgium" -> "🇧🇪";
      case "hungary" -> "🇭🇺";
      case "netherlands" -> "🇳🇱";
      case "italy" -> "🇮🇹";
      case "azerbaijan" -> "🇦🇿";
      case "singapore" -> "🇸🇬";
      case "mexico" -> "🇲🇽";
      case "brazil" -> "🇧🇷";
      case "qatar" -> "🇶🇦";
      case "malaysia" -> "🇲🇾";
      case "united arab emirates", "uae" -> "🇦🇪";
      default -> "🏁";
    };
  }
}
