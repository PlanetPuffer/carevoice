package com.carevoice.transcript;

public record Utterance(int index, Speaker speaker, double start, double end, String text) {}
