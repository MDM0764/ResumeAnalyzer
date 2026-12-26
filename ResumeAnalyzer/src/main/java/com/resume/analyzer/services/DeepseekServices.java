package com.resume.analyzer.services;

import static com.resume.analyzer.utilities.Prompts.DEEPSEEK_RESUME_ANALYSIS_PROMPT;
import static com.resume.analyzer.utilities.Prompts.DEEPSEEK_RESUME_REWRITE_PROMPT;

import java.util.Map;
import java.util.concurrent.ExecutorService;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.resume.analyzer.controller.DeepseekInterface;

@RestController
@ConditionalOnExpression("'${spring.ai.deepseek.api-key:}'.trim().length() > 0")
public class DeepseekServices extends AbstractProviderService implements DeepseekInterface {

//	 Use when using pro model
//	public DeepseekServices(@Qualifier("deepseek") ChatClient chatClient, ExecutorService executor) {
//		super(chatClient, executor);
//	}
	
	public DeepseekServices(@Qualifier("openrouter") ChatClient chatClient, ExecutorService executor, ChatMemory chatMemory) {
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
}
