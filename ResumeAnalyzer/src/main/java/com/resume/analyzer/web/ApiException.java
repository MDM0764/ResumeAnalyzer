package com.resume.analyzer.web;

import org.springframework.http.HttpStatus;

/**
 * Carries the HTTP status an API failure should surface. Thrown by the service layer
 * and translated to a JSON body by {@link ApiExceptionHandler}.
 */
public class ApiException extends RuntimeException {

	private static final long serialVersionUID = 1L;

	private final HttpStatus status;

	public ApiException(HttpStatus status, String message) {
		super(message);
		this.status = status;
	}

	public HttpStatus getStatus() {
		return status;
	}
}
