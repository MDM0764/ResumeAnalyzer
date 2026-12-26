package com.resume.analyzer.services;

import static com.resume.analyzer.utilities.Prompts.DEEPSEEK_RESUME_ANALYSIS_PROMPT;
import static com.resume.analyzer.utilities.Prompts.DEEPSEEK_RESUME_REWRITE_PROMPT;

import java.util.Map;
import java.util.concurrent.ExecutorService;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.ChatMemory;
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
public class OllamaServices extends AbstractProviderService implements OllamaInterface {

	protected OllamaServices(ChatClient chatClient, ExecutorService executor, ChatMemory chatMemory) {
		super(chatClient, executor, chatMemory);
	}

	@Override
	public String chat(Map<String, Object> body) {
		return super.chat(body);
	}

	@Override
	public Map<String, Object> analyze(MultipartFile multipartFile, String jobDesc) {
		return super.analyze(multipartFile, jobDesc, DEEPSEEK_RESUME_ANALYSIS_PROMPT, DEEPSEEK_RESUME_REWRITE_PROMPT);
	}

	@Override
	public void clear(Map<String, Object> body) {
		super.clear(body);
	}

	private ApiException unavailable() {
//		log.warn("Ollama endpoint invoked, but Ollama is not available in this deployment");
		return new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
				"Ollama is not available, please use other options.");
	}
}
