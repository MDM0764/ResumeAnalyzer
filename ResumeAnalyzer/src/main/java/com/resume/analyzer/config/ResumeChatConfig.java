package com.resume.analyzer.config;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.deepseek.DeepSeekChatModel;
import org.springframework.ai.deepseek.DeepSeekChatOptions;
import org.springframework.ai.deepseek.api.DeepSeekApi;
import org.springframework.ai.google.genai.GoogleGenAiChatModel;
import org.springframework.ai.google.genai.GoogleGenAiChatOptions;
import org.springframework.ai.model.tool.ToolCallingManager;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.google.genai.Client;

@Configuration
public class ResumeChatConfig {

	@Value("${spring.ai.google.genai.api-key:}")
	private String geminiApiKey;

	@Value("${spring.ai.google.genai.chat.options.model:gemini-3.5-flash}")
	private String geminiModel;

	@Value("${spring.ai.deepseek.api-key:}")
	private String deepseekApiKey;

	@Value("${spring.ai.deepseek.chat.model:deepseek-v4-pro}")
	private String deepseekModel;

	@Bean
	ExecutorService getExecutorService() {
		return Executors.newVirtualThreadPerTaskExecutor();
	}

	// Each provider is only wired up when its API key is present. This lets the app boot
	// with a single key (e.g. only DEEPSEEK_API_KEY) instead of failing on a missing provider.

	@Bean("gemini")
	@ConditionalOnExpression("'${spring.ai.google.genai.api-key:}'.trim().length() > 0")
	ChatClient geminiChatClient(GoogleGenAiChatModel chatModel) {
		return ChatClient.builder(chatModel).build();
	}

	@Bean
	@ConditionalOnExpression("'${spring.ai.google.genai.api-key:}'.trim().length() > 0")
	GoogleGenAiChatModel geminiChatModel() {
		GoogleGenAiChatOptions options = GoogleGenAiChatOptions.builder().model(geminiModel).temperature(0.7)
				.maxOutputTokens(2000).build();
		return GoogleGenAiChatModel.builder().options(options)
				.genAiClient(Client.builder().apiKey(geminiApiKey).build()).build();
	}

	@Bean("deepseek")
	@ConditionalOnExpression("'${spring.ai.deepseek.api-key:}'.trim().length() > 0")
	ChatClient deepseekChatClient(DeepSeekChatModel chatModel) {
		return ChatClient.builder(chatModel).build();
	}

	@Bean
	@ConditionalOnExpression("'${spring.ai.deepseek.api-key:}'.trim().length() > 0")
	DeepSeekChatModel deepseekChatModel() {
		DeepSeekApi deepSeekApi = DeepSeekApi.builder().apiKey(deepseekApiKey).build();
		DeepSeekChatOptions options = DeepSeekChatOptions.builder().model(deepseekModel).maxTokens(2000).build();
		return DeepSeekChatModel.builder().deepSeekApi(deepSeekApi).options(options)
				.toolCallingManager(ToolCallingManager.builder().build()).build();
	}

}
