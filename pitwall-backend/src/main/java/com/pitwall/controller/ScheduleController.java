package com.pitwall.controller;

import com.pitwall.service.ScheduleService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/schedule")
public class ScheduleController {

  private final ScheduleService scheduleService;

  public ScheduleController(ScheduleService scheduleService) {
    this.scheduleService = scheduleService;
  }

  @GetMapping("/current")
  public Mono<ResponseEntity<List<Map<String, Object>>>> getCurrentSchedule() {
    return scheduleService.getCurrentSeasonSchedule()
      .map(ResponseEntity::ok)
      .onErrorResume(error -> Mono.just(ResponseEntity.ok(List.of())));
  }

  /** Season to display, its podiums, and next season's calendar once it is over. */
  @GetMapping("/overview")
  public Mono<ResponseEntity<Map<String, Object>>> getOverview() {
    return scheduleService.getOverview()
      .map(ResponseEntity::ok)
      .onErrorResume(error -> Mono.just(ResponseEntity.status(502).build()));
  }
}
