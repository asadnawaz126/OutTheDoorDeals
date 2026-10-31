package com.outthedoordeals.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Reads the reply text out of a Messages API response body.
 * Blocks are matched by type because a response may not start with a text block,
 * and a refusal is a normal HTTP 200 that may carry no text at all.
 */
final class ClaudeResponses {

    private ClaudeResponses() {}

    static String text(ObjectMapper objectMapper, String responseBody) {
        JsonNode root;
        try {
            root = objectMapper.readTree(responseBody);
        } catch (Exception e) {
            throw new RuntimeException("Failed to parse Anthropic API response", e);
        }

        String stopReason = root.path("stop_reason").asText();
        if ("refusal".equals(stopReason)) {
            throw new RuntimeException("Anthropic API refused the request: " + root.path("stop_details"));
        }

        for (JsonNode block : root.path("content")) {
            if ("text".equals(block.path("type").asText())) {
                return block.path("text").asText();
            }
        }
        throw new RuntimeException("Anthropic API response had no text block (stop_reason: " + stopReason + ")");
    }
}
