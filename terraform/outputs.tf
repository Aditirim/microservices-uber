output "gateway_url" {
  description = "Public HTTP URL of the Application Load Balancer forwarding to the Gateway service."
  value       = "http://${aws_lb.gateway.dns_name}"
}

output "ecr_repository_urls" {
  description = "ECR repository URLs for pushing Docker images."
  value       = { for k, v in aws_ecr_repository.services : k => v.repository_url }
}

output "ecs_cluster_name" {
  description = "Name of the ECS Fargate cluster."
  value       = aws_ecs_cluster.main.name
}

output "ecs_service_names" {
  description = "Names of the four independent ECS Fargate services."
  value = {
    gateway = aws_ecs_service.gateway.name
    user    = aws_ecs_service.user.name
    captain = aws_ecs_service.captain.name
    ride    = aws_ecs_service.ride.name
  }
}

output "cloud_map_dns_endpoints" {
  description = "Internal Cloud Map DNS endpoints used between services inside the VPC."
  value = {
    for k, port in local.service_ports :
    k => "http://${k}.${var.cloud_map_namespace}:${port}"
  }
}

output "rabbitmq_broker_id" {
  description = "Amazon MQ RabbitMQ broker ID."
  value       = aws_mq_broker.rabbitmq.id
}

output "cloudwatch_log_groups" {
  description = "CloudWatch Log Group names for the four services."
  value       = { for k, v in aws_cloudwatch_log_group.services : k => v.name }
}

output "frontend_bucket_name" {
  description = "Name of the S3 bucket hosting the React frontend static website."
  value       = aws_s3_bucket.frontend.id
}

output "frontend_website_url" {
  description = "Public HTTP URL for the S3 static website frontend."
  value       = "http://${aws_s3_bucket_website_configuration.frontend.website_endpoint}"
}
