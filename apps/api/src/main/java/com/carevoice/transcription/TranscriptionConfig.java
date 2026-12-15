package com.carevoice.transcription;

import com.carevoice.demo.DemoScenarios;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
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

    @Bean(destroyMethod = "shutdown")
    Executor transcriptionExecutor() {
        // Rejecting beats queueing without limit: the caller marks the recording failed and the doctor can retry.
        return new ThreadPoolExecutor(2, 2, 0, TimeUnit.SECONDS, new ArrayBlockingQueue<>(50),
                Thread.ofPlatform().name("transcription-", 1).factory(), new ThreadPoolExecutor.AbortPolicy());
    }
}
