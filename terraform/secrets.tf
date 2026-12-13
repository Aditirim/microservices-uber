# SECURITY NOTE: Values passed into aws_secretsmanager_secret_version resources
# are stored in plaintext inside Terraform state (terraform.tfstate). Keep
# terraform.tfstate and *.tfplan excluded via .gitignore and use encrypted
# remote state (e.g., S3 + KMS) for any shared or production environment.

resource "aws_secretsmanager_secret" "jwt_secret" {
  name                    = "${local.name_prefix}/jwt-secret"
  description             = "Shared JWT secret for user, captain, and ride services"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "jwt_secret" {
  secret_id     = aws_secretsmanager_secret.jwt_secret.id
  secret_string = var.jwt_secret
}

resource "aws_secretsmanager_secret" "mongo_url_user" {
  name                    = "${local.name_prefix}/mongo-url-user"
  description             = "MongoDB Atlas URI for user service"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "mongo_url_user" {
  secret_id     = aws_secretsmanager_secret.mongo_url_user.id
  secret_string = var.mongo_url_user
}

resource "aws_secretsmanager_secret" "mongo_url_captain" {
  name                    = "${local.name_prefix}/mongo-url-captain"
  description             = "MongoDB Atlas URI for captain service"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "mongo_url_captain" {
  secret_id     = aws_secretsmanager_secret.mongo_url_captain.id
  secret_string = var.mongo_url_captain
}

resource "aws_secretsmanager_secret" "mongo_url_ride" {
  name                    = "${local.name_prefix}/mongo-url-ride"
  description             = "MongoDB Atlas URI for ride service"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "mongo_url_ride" {
  secret_id     = aws_secretsmanager_secret.mongo_url_ride.id
  secret_string = var.mongo_url_ride
}

resource "aws_secretsmanager_secret" "rabbit_url" {
  name                    = "${local.name_prefix}/rabbit-url"
  description             = "AMQPS connection string for Amazon MQ RabbitMQ"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "rabbit_url" {
  secret_id = aws_secretsmanager_secret.rabbit_url.id
  secret_string = format(
    "amqps://%s:%s@%s",
    urlencode(var.rabbitmq_username),
    urlencode(var.rabbitmq_password),
    replace(aws_mq_broker.rabbitmq.instances[0].endpoints[0], "amqps://", "")
  )
}
