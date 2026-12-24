import { Stack, StackProps, Duration } from 'aws-cdk-lib';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';

export interface ApiStackProps extends StackProps {
  repository: ecr.IRepository;
  imageTag: string;
  deepseekApiKey: string;
  geminiApiKey?: string;
}

export class ApiStack extends Stack {
  public readonly handler: lambda.DockerImageFunction;
  public readonly functionUrl: lambda.FunctionUrl;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const logGroup = new logs.LogGroup(this, 'ApiLogGroup', {
      logGroupName: '/aws/lambda/resume-analyzer-api',
      retention: logs.RetentionDays.ONE_WEEK,
    });

    this.handler = new lambda.DockerImageFunction(this, 'ApiFunction', {
      functionName: 'resume-analyzer-api',
      code: lambda.DockerImageCode.fromEcr(props.repository, {
        tagOrDigest: props.imageTag,
      }),
      architecture: lambda.Architecture.ARM_64, // Graviton, matches Dockerfile.lambda's --platform linux/arm64
      // 2048 MB: the Dockerfile's -Xmx1024m needs headroom for metaspace,
      // thread stacks and the Lambda runtime itself, not just the JVM heap.
      memorySize: 2048,
      timeout: Duration.seconds(55), // stays under CloudFront's 60s origin-timeout ceiling (see SiteStack)
      reservedConcurrentExecutions: 5, // cost + abuse cap for a personal project
      logGroup,
      environment: {
        SPRING_PROFILES_ACTIVE: 'lambda',
        DEEPSEEK_API_KEY: props.deepseekApiKey,
        ...(props.geminiApiKey ? { GEMINI_API_KEY: props.geminiApiKey } : {}),
      },
    });

    this.functionUrl = this.handler.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.AWS_IAM, // only CloudFront (via OAC) may invoke it
      invokeMode: lambda.InvokeMode.BUFFERED,
    });
  }
}
