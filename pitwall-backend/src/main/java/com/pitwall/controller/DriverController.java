package com.pitwall.controller;

import com.pitwall.service.DriverService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.util.Map;

@RestController
@RequestMapping("/api/drivers")
public class DriverController {

  private final DriverService driverService;

  public DriverController(DriverService driverService) {
    this.driverService = driverService;
  }

  /** Current grid ordered by championship position. */
  @GetMapping
  public Mono<ResponseEntity<Map<String, Object>>> getGrid() {
    return driverService.getGrid()
      .map(ResponseEntity::ok)
      .onErrorResume(e -> Mono.just(ResponseEntity.status(502).build()));
  }

  /** Profile by driverId ("antonelli"), code ("ANT") or car number ("12"). */
  @GetMapping("/{key}")
  public Mono<ResponseEntity<Map<String, Object>>> getProfile(@PathVariable String key) {
    return driverService.getProfile(key)
      .map(ResponseEntity::ok)
      .defaultIfEmpty(ResponseEntity.notFound().build())
      .onErrorResume(e -> Mono.just(ResponseEntity.status(502).build()));
  }
}
