package com.carevoice.transcription;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("carevoice.deepgram")
public record DeepgramProperties(String apiKey, String baseUrl) {}
