package com.carevoice.transcription;

import com.carevoice.transcript.Speaker;
import com.carevoice.transcript.Utterance;
import com.fasterxml.jackson.databind.JsonNode;
import java.net.http.HttpClient;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

public class DeepgramTranscriber implements Transcriber {

    private final RestClient http;

    public DeepgramTranscriber(String baseUrl, String apiKey) {
        // Cleartext HTTP/2 upgrade is not needed and breaks simple stub servers.
        HttpClient client = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(10)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(Duration.ofMinutes(10));
        this.http = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.AUTHORIZATION, "Token " + apiKey)
                .build();
    }

    @Override
    public TranscriptionResult transcribe(Path audio, String mimeType, String encounterReason) {
        JsonNode response;
        try {
            response = http.post()
                    .uri("/v1/listen?model=nova-3&diarize=true&utterances=true&smart_format=true")
                    .contentType(MediaType.parseMediaType(mimeType))
                    .body(new FileSystemResource(audio))
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientException e) {
            throw new TranscriptionException("The transcription service failed; try again", e);
        }
        if (response == null) {
            throw new TranscriptionException("The transcription service returned nothing; try again");
        }
        List<Utterance> utterances = new ArrayList<>();
        for (JsonNode u : response.at("/results/utterances")) {
            String text = u.path("transcript").asText("").strip();
            if (text.isEmpty()) {
                continue;
            }
            // Deepgram numbers speakers in order of first speech; the doctor is assumed to open the visit.
            Speaker speaker = u.path("speaker").asInt(0) == 0 ? Speaker.DOCTOR : Speaker.PATIENT;
            utterances.add(new Utterance(utterances.size(), speaker, u.path("start").asDouble(),
                    u.path("end").asDouble(), text));
        }
        if (utterances.isEmpty()) {
            throw new TranscriptionException("No speech was found in the recording");
        }
        JsonNode duration = response.at("/metadata/duration");
        return new TranscriptionResult(utterances, duration.isNumber() ? duration.asDouble() : null);
    }
}
