package com.pitwall.controller;

import com.pitwall.service.YouTubeService;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping("/api/highlights")
public class HighlightsController {

  private final YouTubeService youTubeService;

  public HighlightsController(YouTubeService youTubeService) {
    this.youTubeService = youTubeService;
  }

  @GetMapping
  public Mono<String> getHighlights() {
    return youTubeService.getLatestHighlights();
  }
}
