package com.carevoice.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("carevoice.openai")
public record OpenAiProperties(String apiKey, String model, String baseUrl) {}
