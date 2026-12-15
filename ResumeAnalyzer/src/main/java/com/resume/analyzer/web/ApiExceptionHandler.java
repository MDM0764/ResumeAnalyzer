package com.resume.analyzer.web;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * Turns failures into a consistent JSON shape: {@code {"error": "...", "message": "..."}}.
 * The frontend reads {@code error.response.data.message}.
 */
@RestControllerAdvice
public class ApiExceptionHandler {

	@ExceptionHandler(ApiException.class)
	public ResponseEntity<Map<String, Object>> handleApiException(ApiException ex) {
		return build(ex.getStatus(), ex.getMessage());
	}

	@ExceptionHandler(MaxUploadSizeExceededException.class)
	public ResponseEntity<Map<String, Object>> handleMaxUploadSize(MaxUploadSizeExceededException ex) {
		return build(HttpStatus.CONTENT_TOO_LARGE, "File is too large. Maximum size is 5 MB.");
	}

	@ExceptionHandler(MissingServletRequestPartException.class)
	public ResponseEntity<Map<String, Object>> handleMissingPart(MissingServletRequestPartException ex) {
		return build(HttpStatus.BAD_REQUEST, "Missing required part: " + ex.getRequestPartName());
	}

	@ExceptionHandler(MissingServletRequestParameterException.class)
	public ResponseEntity<Map<String, Object>> handleMissingParameter(MissingServletRequestParameterException ex) {
		return build(HttpStatus.BAD_REQUEST, "Missing required parameter: " + ex.getParameterName());
	}

	@ExceptionHandler(MultipartException.class)
	public ResponseEntity<Map<String, Object>> handleMultipart(MultipartException ex) {
		return build(HttpStatus.BAD_REQUEST, "Invalid multipart request.");
	}

	@ExceptionHandler(NoResourceFoundException.class)
	public ResponseEntity<Map<String, Object>> handleNotFound(NoResourceFoundException ex) {
		return build(HttpStatus.NOT_FOUND, "Resource not found.");
	}

	@ExceptionHandler(Exception.class)
	public ResponseEntity<Map<String, Object>> handleUnexpected(Exception ex) {
		return build(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected server error.");
	}

	private ResponseEntity<Map<String, Object>> build(HttpStatus status, String message) {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("error", status.getReasonPhrase());
		body.put("message", message);
		return ResponseEntity.status(status).body(body);
	}
}
