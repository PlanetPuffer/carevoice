package com.carevoice.transcription;

import com.carevoice.demo.DemoScenarios;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

@Configuration
@EnableConfigurationProperties(DeepgramProperties.class)
class TranscriptionConfig {

    private static final Logger log = LoggerFactory.getLogger(TranscriptionConfig.class);

    @Bean
    Transcriber transcriber(DeepgramProperties deepgram, DemoScenarios scenarios) {
        if (StringUtils.hasText(deepgram.apiKey())) {
            log.info("Transcription: Deepgram");
            return new DeepgramTranscriber(deepgram.baseUrl(), deepgram.apiKey());
        }
        log.info("Transcription: demo mode (no DEEPGRAM_API_KEY)");
        return new DemoTranscriber(scenarios);
    }
}
