import { Stack, StackProps, RemovalPolicy } from 'aws-cdk-lib';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import { Construct } from 'constructs';

export class EcrStack extends Stack {
  public readonly repository: ecr.Repository;

  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    this.repository = new ecr.Repository(this, 'ResumeAnalyzerRepo', {
      repositoryName: 'resume-analyzer-api',
      imageScanOnPush: true, // free basic CVE scan on every push
      imageTagMutability: ecr.TagMutability.IMMUTABLE, // every deploy is :<git-sha>, never overwritten
      removalPolicy: RemovalPolicy.DESTROY,
      emptyOnDelete: true, // lets `cdk destroy` remove a non-empty repo cleanly
      lifecycleRules: [
        {
          rulePriority: 1,
          description: 'Keep only the newest 3 images',
          tagStatus: ecr.TagStatus.ANY,
          maxImageCount: 3,
        },
      ],
    });
  }
}
