import { Stack, StackProps, Duration } from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cwActions from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import { Construct } from 'constructs';

export interface ObservabilityStackProps extends StackProps {
  apiFunction: lambda.IFunction;
  distribution: cloudfront.Distribution;
  alertEmail?: string;
}

export class ObservabilityStack extends Stack {
  constructor(scope: Construct, id: string, props: ObservabilityStackProps) {
    super(scope, id, props);

    const topic = new sns.Topic(this, 'AlertsTopic', {
      topicName: 'resume-analyzer-alerts',
    });
    if (props.alertEmail) {
      topic.addSubscription(new subscriptions.EmailSubscription(props.alertEmail));
    }
    // If alertEmail was omitted, subscribe manually later with:
    //   aws sns subscribe --topic-arn <arn> --protocol email --notification-endpoint you@example.com
    // then confirm via the email AWS sends.
    const action = new cwActions.SnsAction(topic);

    new cloudwatch.Alarm(this, 'LambdaErrorsAlarm', {
      metric: props.apiFunction.metricErrors({ period: Duration.minutes(5), statistic: 'Sum' }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(action);

    new cloudwatch.Alarm(this, 'LambdaThrottlesAlarm', {
      metric: props.apiFunction.metricThrottles({ period: Duration.minutes(5), statistic: 'Sum' }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(action);

    new cloudwatch.Alarm(this, 'LambdaP95LatencyAlarm', {
      metric: props.apiFunction.metricDuration({ period: Duration.minutes(5), statistic: 'p95' }),
      threshold: 45_000, // ms; Lambda's own timeout is 55s
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(action);

    // CloudFront publishes its metrics only to us-east-1, regardless of which
    // edge locations serve traffic. Since this stack's own Region is already
    // us-east-1, no cross-region alarm setup is needed here. If you ever move
    // these stacks to a different Region, this alarm needs special handling.
    const cf5xxMetric = new cloudwatch.Metric({
      namespace: 'AWS/CloudFront',
      metricName: '5xxErrorRate',
      dimensionsMap: { DistributionId: props.distribution.distributionId, Region: 'Global' },
      statistic: 'Average',
      period: Duration.minutes(5),
    });

    new cloudwatch.Alarm(this, 'CloudFront5xxAlarm', {
      metric: cf5xxMetric,
      threshold: 5, // percent
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(action);
  }
}
