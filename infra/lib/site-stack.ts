import { Stack, StackProps, RemovalPolicy, Duration } from 'aws-cdk-lib';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export interface SiteStackProps extends StackProps {
  apiFunction: lambda.IFunction;
  apiFunctionUrl: lambda.FunctionUrl;
}

export class SiteStack extends Stack {
  public readonly distribution: cloudfront.Distribution;
  public readonly siteBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: SiteStackProps) {
    super(scope, id, props);

    this.siteBucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true, // clean `cdk destroy`, matches a disposable demo bucket
    });

    // SPA routing: rewrite any extension-less path to /index.html.
    // Attached only to the default (site) behavior below, never to /v1/*,
    // so a real 403/404 from the API is never swallowed into an HTML page.
    const spaRewrite = new cloudfront.Function(this, 'SpaRewrite', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`
function handler(event) {
  var request = event.request;
  if (!/\\.[a-zA-Z0-9]+$/.test(request.uri)) {
    request.uri = '/index.html';
  }
  return request;
}
`.trim()),
    });

    const securityHeaders = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeaders', {
      securityHeadersBehavior: {
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(365),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
      },
    });

    // THE FIX: CloudFront's default origin response timeout is 30 seconds
    // regardless of the Lambda function's own 55s timeout, and CDK's
    // FunctionUrlOrigin read timeout defaults to 30s unless set explicitly.
    // Without this, any DeepSeek reply over 30s returns a 504 even though
    // Lambda is still running. 55s is the highest value allowed without an
    // AWS quota-increase request (the ceiling is 60s).
    const apiOrigin = origins.FunctionUrlOrigin.withOriginAccessControl(props.apiFunctionUrl, {
      readTimeout: Duration.seconds(55),
      keepaliveTimeout: Duration.seconds(55),
    });

    const siteOrigin = origins.S3BucketOrigin.withOriginAccessControl(this.siteBucket);

    this.distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100, // North America + Europe; use PRICE_CLASS_200 if you expect APAC/India viewers
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: siteOrigin,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
        responseHeadersPolicy: securityHeaders,
        functionAssociations: [
          { function: spaRewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
      additionalBehaviors: {
        '/assets/*': {
          origin: siteOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED, // long TTL comes from the object's own Cache-Control (hashed filenames)
          compress: true,
        },
        '/v1/*': {
          origin: apiOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    });

    // Let only THIS distribution invoke the Function URL — an exact sourceArn,
    // never a distribution/* wildcard. This lives here in SiteStack, which
    // already depends on ApiStack, so there is no circular stack reference:
    // the distribution doesn't exist yet when apiOrigin is built above, but
    // it does exist by the time this permission is created.
    new lambda.CfnPermission(this, 'AllowCloudFrontInvoke', {
      action: 'lambda:InvokeFunctionUrl',
      functionName: props.apiFunction.functionName,
      principal: 'cloudfront.amazonaws.com',
      functionUrlAuthType: 'AWS_IAM',
      sourceArn: `arn:aws:cloudfront::${this.account}:distribution/${this.distribution.distributionId}`,
    });
  }
}
