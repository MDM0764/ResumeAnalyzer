#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { EcrStack } from '../lib/ecr-stack';
import { ApiStack } from '../lib/api-stack';
import { SiteStack } from '../lib/site-stack';
import { ObservabilityStack } from '../lib/observability-stack';

const app = new cdk.App();

// CDK_DEFAULT_ACCOUNT / CDK_DEFAULT_REGION are set automatically from your
// active AWS profile when you run any `cdk` command. The literals below are
// only a fallback; replace '391713637809' / 'us-east-1' if your account's
// confirmed Region (AWS Settings) ever differs.
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT ?? '391713637809',
  region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
};

const ecrStack = new EcrStack(app, 'EcrStack', { env });

// ApiStack refuses to synth without an explicit image tag, by design: this is
// what stops you from ever deploying an undefined or ":latest" image.
// First-time synth (before you've even built an image): pass a placeholder,
//   npx cdk synth -c imageTag=init
// Real deploy, once Phase 2 has pushed an image:
//   npx cdk deploy ApiStack -c imageTag=$TAG
const imageTag = app.node.tryGetContext('imageTag');
if (!imageTag) {
  throw new Error(
    'Missing required context "imageTag". Pass it with -c imageTag=<value>, ' +
      'e.g. "npx cdk synth -c imageTag=init" for a first test, or the real ' +
      'git short-sha when deploying ApiStack for real.'
  );
}

// Required even for a first synth, since ApiStack's Lambda environment needs
// a value (dummy is fine for synth-only; the real key is required to deploy).
const deepseekKey = process.env.DEEPSEEK_API_KEY;
if (!deepseekKey) {
  throw new Error(
    'Missing $env:DEEPSEEK_API_KEY. Set it in this terminal session before ' +
      'running synth or deploy, e.g. $env:DEEPSEEK_API_KEY = "sk-..."'
  );
}
const geminiKey = process.env.GEMINI_API_KEY; // optional

const apiStack = new ApiStack(app, 'ApiStack', {
  env,
  repository: ecrStack.repository,
  imageTag,
  deepseekApiKey: deepseekKey,
  geminiApiKey: geminiKey,
});

const siteStack = new SiteStack(app, 'SiteStack', {
  env,
  apiFunction: apiStack.handler,
  apiFunctionUrl: apiStack.functionUrl,
});

new ObservabilityStack(app, 'ObservabilityStack', {
  env,
  apiFunction: apiStack.handler,
  distribution: siteStack.distribution,
  alertEmail: process.env.ALERT_EMAIL, // optional; subscribe manually later if omitted
});
