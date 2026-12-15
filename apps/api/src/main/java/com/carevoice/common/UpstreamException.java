package com.carevoice.common;

/** An external provider failed; maps to 502. */
public class UpstreamException extends RuntimeException {

    public UpstreamException(String message, Throwable cause) {
        super(message, cause);
    }
}
