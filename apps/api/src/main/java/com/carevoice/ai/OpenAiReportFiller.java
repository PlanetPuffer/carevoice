package com.carevoice.ai;

import com.carevoice.report.EvidenceRef;
import com.carevoice.report.FieldValue;
import com.carevoice.template.TemplateField;
import com.carevoice.template.TemplateField.Kind;
import com.carevoice.transcript.Utterance;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

class OpenAiReportFiller implements ReportFiller {

    private static final Logger log = LoggerFactory.getLogger(OpenAiReportFiller.class);
    private static final Pattern BULLET = Pattern.compile("^\\s*(?:[-*\\u2022]\\s*|\\d+[.)]\\s+)");

    private final OpenAiClient client;
    private final ObjectMapper mapper;

    OpenAiReportFiller(OpenAiClient client, ObjectMapper mapper) {
        this.client = client;
        this.mapper = mapper;
    }

    @Override
    public Map<String, FieldValue> fill(List<TemplateField> fields, List<TranscriptInput> transcripts,
            boolean builtInTemplate) {
        String content = client.complete(Prompts.SYSTEM, Prompts.user(fields, transcripts), schema(fields));
        JsonNode root = parse(content);
        Map<Long, Set<Integer>> citable = new HashMap<>();
        for (TranscriptInput t : transcripts) {
            citable.put(t.transcriptId(), t.utterances().stream().map(Utterance::index).collect(Collectors.toSet()));
        }
        Map<String, FieldValue> values = new LinkedHashMap<>();
        for (TemplateField field : fields) {
            JsonNode node = root == null ? null : root.get(field.key());
            values.put(field.key(), node != null && node.isObject() ? value(field, node, citable) : FieldValue.missing());
        }
        return values;
    }

    private JsonNode parse(String content) {
        try {
            JsonNode root = mapper.readTree(content);
            if (root != null && root.isObject()) {
                return root;
            }
        } catch (JsonProcessingException e) {
            // falls through to the warning below
        }
        // Never log the content: it is derived from patient conversation.
        log.warn("OpenAI returned no usable JSON object ({} characters); marking all fields not mentioned",
                content.length());
        return null;
    }

    private static FieldValue value(TemplateField field, JsonNode node, Map<Long, Set<Integer>> citable) {
        String text = text(node.get("text"), field.kind());
        if (node.path("not_mentioned").asBoolean(false) || text.isBlank()) {
            return FieldValue.missing();
        }
        List<EvidenceRef> evidence = new ArrayList<>();
        Set<EvidenceRef> seen = new HashSet<>();
        for (JsonNode ref : node.path("evidence")) {
            if (!ref.path("t").isIntegralNumber() || !ref.path("u").isIntegralNumber()) {
                continue;
            }
            long transcriptId = ref.get("t").asLong();
            Set<Integer> indexes = citable.get(transcriptId);
            if (indexes != null && ref.get("u").canConvertToInt() && indexes.contains(ref.get("u").asInt())) {
                EvidenceRef evidenceRef = new EvidenceRef(transcriptId, ref.get("u").asInt());
                if (seen.add(evidenceRef)) {
                    evidence.add(evidenceRef);
                }
            }
        }
        return FieldValue.of(text, evidence);
    }

    private static String text(JsonNode node, Kind kind) {
        if (node == null || node.isNull()) {
            return "";
        }
        String raw;
        if (node.isArray()) {
            List<String> items = new ArrayList<>();
            node.forEach(item -> items.add(item.asText("")));
            raw = String.join("\n", items);
        } else {
            raw = node.asText("");
        }
        if (kind != Kind.LIST) {
            return raw.trim();
        }
        List<String> bullets = new ArrayList<>();
        for (String line : raw.split("\\R")) {
            String item = BULLET.matcher(line).replaceFirst("").trim();
            if (!item.isEmpty()) {
                bullets.add("- " + item);
            }
        }
        return String.join("\n", bullets);
    }

    private static Map<String, Object> schema(List<TemplateField> fields) {
        Map<String, Object> ref = Map.of("type", "object", "additionalProperties", false,
                "required", List.of("t", "u"),
                "properties", Map.of("t", Map.of("type", "integer"), "u", Map.of("type", "integer")));
        Map<String, Object> fieldSchema = Map.of("type", "object", "additionalProperties", false,
                "required", List.of("text", "evidence", "not_mentioned"),
                "properties", Map.of(
                        "text", Map.of("type", "string"),
                        "evidence", Map.of("type", "array", "items", ref),
                        "not_mentioned", Map.of("type", "boolean")));
        Map<String, Object> properties = new LinkedHashMap<>();
        fields.forEach(f -> properties.put(f.key(), fieldSchema));
        return Map.of("type", "object", "additionalProperties", false,
                "required", fields.stream().map(TemplateField::key).toList(), "properties", properties);
    }
}
