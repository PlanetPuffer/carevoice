package com.carevoice.ai;

import com.carevoice.demo.DemoScenarios;
import com.carevoice.template.HeuristicTemplateExtractor;
import com.carevoice.template.TemplateExtractor;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

@Configuration
@EnableConfigurationProperties(OpenAiProperties.class)
public class AiConfig {

    private static final Logger log = LoggerFactory.getLogger(AiConfig.class);

    @Bean
    ReportFiller reportFiller(OpenAiProperties openai, ObjectMapper mapper, DemoScenarios scenarios) {
        if (StringUtils.hasText(openai.apiKey())) {
            log.info("Report filling: OpenAI ({})", openai.model());
            return new OpenAiReportFiller(client(openai), mapper);
        }
        log.info("Report filling: demo mode (no OPENAI_API_KEY)");
        return new DemoReportFiller(scenarios);
    }

    @Bean
    TemplateExtractor templateExtractor(OpenAiProperties openai, ObjectMapper mapper) {
        return StringUtils.hasText(openai.apiKey())
                ? new OpenAiTemplateExtractor(client(openai), mapper)
                : new HeuristicTemplateExtractor();
    }

    private static OpenAiClient client(OpenAiProperties openai) {
        return new OpenAiClient(openai.baseUrl(), openai.apiKey(), openai.model());
    }
}
