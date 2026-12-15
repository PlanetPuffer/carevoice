package com.carevoice.ai;

import com.carevoice.common.UpstreamException;
import com.fasterxml.jackson.databind.JsonNode;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

class OpenAiClient {

    private static final double TEMPERATURE = 0.2;

    private final RestClient http;
    private final String model;

    OpenAiClient(String baseUrl, String apiKey, String model) {
        // Cleartext HTTP/2 upgrade is not needed and breaks simple stub servers.
        HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(10)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(Duration.ofSeconds(120));
        this.http = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + apiKey)
                .build();
        this.model = model;
    }

    /** Returns the assistant message text, or an empty string when the response carries none. */
    String complete(String system, String user, Map<String, Object> jsonSchema) {
        Map<String, Object> body = Map.of(
                "model", model,
                "temperature", TEMPERATURE,
                "messages", List.of(
                        Map.of("role", "system", "content", system),
                        Map.of("role", "user", "content", user)),
                "response_format", Map.of(
                        "type", "json_schema",
                        "json_schema", Map.of("name", "report_fields", "strict", true, "schema", jsonSchema)));
        try {
            JsonNode response = http.post()
                    .uri("/v1/chat/completions")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
            return response == null ? "" : response.at("/choices/0/message/content").asText("");
        } catch (RestClientException e) {
            throw new UpstreamException("The AI service could not complete the request; try again", e);
        }
    }
}
