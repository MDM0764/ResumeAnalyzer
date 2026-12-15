package com.resume.analyzer.controller;

import java.util.Map;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/v1")
public interface DeepseekInterface {

	@PostMapping("/chat/Deepseek")
	String chat(@RequestBody Map<String, Object> body);

	@PostMapping("/analyze/Deepseek")
	Map<String, Object> analyze(@RequestParam("file") MultipartFile multipartFile,
			@RequestParam("jobDescription") String jobDesc);

	@PostMapping("/clear/Deepseek")
	void clear(@RequestBody Map<String, Object> body);
}
