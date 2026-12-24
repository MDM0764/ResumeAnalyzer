package com.resume.analyzer.services;

import java.io.InputStream;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.InMemoryChatMemoryRepository;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.multipart.MultipartFile;

import com.resume.analyzer.web.ApiException;

/**
 * Shared behaviour for the DeepSeek/Gemini providers: request validation, .docx
 * extraction, bounded provider calls and chat-history assembly.
 *
 * <p>Chat history is supplied by the client on each request (there is no shared
 * server-side memory, which would not survive Lambda's ephemeral containers).</p>
 */
public abstract class AbstractProviderService {

	/** Must stay below the Lambda timeout (55 s) and CloudFront's 60 s origin ceiling. */
	protected static final long PROVIDER_TIMEOUT_SECONDS = 50L;

	private static final long MAX_FILE_BYTES = 5L * 1024 * 1024;
	private static final int MAX_JOB_DESCRIPTION_LENGTH = 20_000;
	private static final int MAX_HISTORY_MESSAGES = 10;

	protected final ChatClient chatClient;
	protected final ExecutorService executor;
	
	private final InMemoryChatMemoryRepository chatMemory;

	protected AbstractProviderService(ChatClient chatClient, ExecutorService executor) {
		this.chatClient = chatClient;
		this.executor = executor;
		this.chatMemory = new InMemoryChatMemoryRepository();
	}

	protected String chat(Map<String, Object> body) {
		if (body == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Request body is required");
		}
		String message = asString(body.get("message"));
		if (message == null || message.isBlank()) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "message is required");
		}
		String prompt = buildPromptWithHistory(body.get("history"), message);
		Future<String> future = executor.submit(() -> chatClient.prompt().user(prompt).call().content());
		return awaitContent(future);
	}

	@Deprecated // Use when using PRO API Keys
	protected Map<String, Object> analyze(MultipartFile file, String jobDescription, String analysisPromptTemplate,
			String rewritePromptTemplate) {
		validateAnalyzeRequest(file, jobDescription);
		String resumeText = extractText(file);
		String analysisPrompt = fill(analysisPromptTemplate, jobDescription, resumeText);
		String rewritePrompt = fill(rewritePromptTemplate, jobDescription, resumeText);

		Map<String, Object> result = new ConcurrentHashMap<>();
		Future<?> analysisFuture = executor.submit(() -> result.put("HonestReview", callProvider(analysisPrompt)));
		Future<?> rewriteFuture = executor.submit(() -> result.put("Suggestions", callProvider(rewritePrompt)));
		awaitAll(analysisFuture, rewriteFuture);

		result.put("conversationId", UUID.randomUUID().toString());
		return result;
	}
	
	protected Map<String, Object> analyzeSynchronous(MultipartFile file, String jobDescription, String analysisPromptTemplate,
			String rewritePromptTemplate) {
		validateAnalyzeRequest(file, jobDescription);
		String resumeText = extractText(file);
		String analysisPrompt = fill(analysisPromptTemplate, jobDescription, resumeText);
		String rewritePrompt = fill(rewritePromptTemplate, jobDescription, resumeText);

		Map<String, Object> result = new ConcurrentHashMap<>();
		Future<?> analysisFuture = executor.submit(() -> result.put("HonestReview", callProvider(analysisPrompt)));
		awaitContent(analysisFuture);
		Future<?> rewriteFuture = executor.submit(() -> result.put("Suggestions", callProvider(rewritePrompt)));
		awaitContent(rewriteFuture);

		result.put("conversationId", UUID.randomUUID().toString());
		return result;
	}

	protected void clear(Map<String, Object> body) {
		// History lives on the client now, so there is nothing to clear server-side.
		try {
			System.out.println("Started Time in Milliseconds: " + System.currentTimeMillis());
			List<String> convorsations = chatMemory.findConversationIds();
			convorsations.forEach(x -> chatMemory.deleteByConversationId(x));
			System.out.println("Ended : " + System.currentTimeMillis());
		} catch (ResourceAccessException e) { // TODO: handle exception
			e.printStackTrace();

		} catch (Exception e) {
			e.printStackTrace();
		}
	}

	protected String callProvider(String prompt) {
		String content = chatClient.prompt().user(prompt).call().content();
		if (content == null || content.isBlank()) {
			throw new ApiException(HttpStatus.BAD_GATEWAY, "AI provider returned an empty response");
		}
		return content;
	}

	protected String awaitContent(Future<?> future) {
		try {
			return future.get(PROVIDER_TIMEOUT_SECONDS, TimeUnit.SECONDS).toString();
		} catch (TimeoutException e) {
			future.cancel(true);
			throw timeout();
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new ApiException(HttpStatus.BAD_GATEWAY, "Request was interrupted");
		} catch (ExecutionException e) {
			throw providerFailure(e.getCause());
		}
	}

	private void awaitAll(Future<?> first, Future<?> second) {
		long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(PROVIDER_TIMEOUT_SECONDS);
		try {
			first.get(remaining(deadline), TimeUnit.NANOSECONDS);
			second.get(remaining(deadline), TimeUnit.NANOSECONDS);
		} catch (TimeoutException e) {
			first.cancel(true);
			second.cancel(true);
			throw timeout();
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new ApiException(HttpStatus.BAD_GATEWAY, "Request was interrupted");
		} catch (ExecutionException e) {
			first.cancel(true);
			second.cancel(true);
			throw providerFailure(e.getCause());
		}
	}

	private long remaining(long deadlineNanos) {
		return Math.max(1L, deadlineNanos - System.nanoTime());
	}

	private ApiException timeout() {
		return new ApiException(HttpStatus.GATEWAY_TIMEOUT,
				"AI provider did not respond within " + PROVIDER_TIMEOUT_SECONDS + " seconds");
	}

	private ApiException providerFailure(Throwable cause) {
		if (cause instanceof ApiException apiException) {
			return apiException;
		}
		String detail = cause != null && cause.getMessage() != null ? cause.getMessage() : "unknown error";
		if (detail.length() > 300) {
			detail = detail.substring(0, 300);
		}
		return new ApiException(HttpStatus.BAD_GATEWAY, "AI provider error: " + detail);
	}

	protected void validateAnalyzeRequest(MultipartFile file, String jobDescription) {
		if (file == null || file.isEmpty()) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Resume file is required");
		}
		if (file.getSize() > MAX_FILE_BYTES) {
			throw new ApiException(HttpStatus.CONTENT_TOO_LARGE, "File is too large. Maximum size is 5 MB.");
		}
		if (jobDescription == null || jobDescription.isBlank()) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "Job description is required");
		}
		if (jobDescription.length() > MAX_JOB_DESCRIPTION_LENGTH) {
			throw new ApiException(HttpStatus.BAD_REQUEST,
					"Job description is too long (maximum " + MAX_JOB_DESCRIPTION_LENGTH + " characters)");
		}
		if (!isDocx(file)) {
			throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE,
					"Unsupported file format. Please upload a .docx resume.");
		}
	}

	private boolean isDocx(MultipartFile file) {
		try (InputStream in = file.getInputStream()) {
			byte[] header = in.readNBytes(4);
			return header.length == 4 && header[0] == 0x50 && header[1] == 0x4B && header[2] == 0x03
					&& header[3] == 0x04;
		} catch (Exception e) {
			return false;
		}
	}

	protected String extractText(MultipartFile file) {
		try (InputStream in = file.getInputStream();
				XWPFDocument document = new XWPFDocument(in);
				XWPFWordExtractor extractor = new XWPFWordExtractor(document)) {
			String text = extractor.getText();
			if (text == null || text.isBlank()) {
				throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,
						"No readable text was found in the uploaded resume.");
			}
			return text;
		} catch (ApiException e) {
			throw e;
		} catch (Exception e) {
			throw new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE,
					"Could not read the Word document. Please upload a valid .docx file.");
		}
	}

	protected String fill(String template, String jobDescription, String resumeText) {
		return template.replace("{JOB_DESCRIPTION}", jobDescription).replace("{RESUME}", resumeText);
	}

	private String buildPromptWithHistory(Object historyObject, String message) {
		if (!(historyObject instanceof List<?> history) || history.isEmpty()) {
			return message;
		}
		StringBuilder transcript = new StringBuilder();
		int start = Math.max(0, history.size() - MAX_HISTORY_MESSAGES);
		for (int i = start; i < history.size(); i++) {
			if (!(history.get(i) instanceof Map<?, ?> messageMap)) {
				continue;
			}
			String text = asString(messageMap.get("text"));
			if (text == null || text.isBlank()) {
				continue;
			}
			String sender = asString(messageMap.get("sender"));
			transcript.append("user".equalsIgnoreCase(sender) ? "User: " : "Assistant: ").append(text).append('\n');
		}
		transcript.append("User: ").append(message);
		return transcript.toString();
	}

	private static String asString(Object value) {
		return value == null ? null : value.toString();
	}
}
