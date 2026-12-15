package com.resume.analyzer.services;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.resume.analyzer.controller.OllamaInterface;
import com.resume.analyzer.web.ApiException;

import lombok.extern.slf4j.Slf4j;

/**
 * Ollama cannot run inside AWS Lambda (it needs a local model server and lots of
 * memory), so every Ollama endpoint responds with a clear 503 instead of timing out
 * against localhost.
 */
@Slf4j
@RestController
public class OllamaServices implements OllamaInterface {

	@Override
	public String chat(Map<String, Object> body) {
		throw unavailable();
	}

	@Override
	public Map<String, Object> analyze(MultipartFile multipartFile, String jobDesc) {
		throw unavailable();
	}

	@Override
	public void clear(Map<String, Object> body) {
		throw unavailable();
	}

	private ApiException unavailable() {
		log.warn("Ollama endpoint invoked, but Ollama is not available in this deployment");
		return new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
				"Ollama is not available, please use other options.");
	}
}
