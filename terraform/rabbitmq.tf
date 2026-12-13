# Amazon MQ for RabbitMQ (Private VPC endpoint, EBS-backed persistence, TLS AMQPS)
# Note: mq.t3.micro is deprecated/EOL; mq.m7g.medium is the smallest supported type.
resource "aws_mq_broker" "rabbitmq" {
  broker_name                = "${local.name_prefix}-rabbitmq"
  engine_type                = "RabbitMQ"
  engine_version             = var.rabbitmq_engine_version
  host_instance_type         = var.rabbitmq_instance_type
  deployment_mode            = "SINGLE_INSTANCE"
  publicly_accessible        = false
  auto_minor_version_upgrade = true

  subnet_ids      = [aws_subnet.private[0].id]
  security_groups = [aws_security_group.rabbitmq.id]

  user {
    username = var.rabbitmq_username
    password = var.rabbitmq_password
  }

  logs {
    general = true
  }

  tags = {
    Name = "${local.name_prefix}-rabbitmq"
  }
}
