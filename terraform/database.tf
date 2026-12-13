# Database Decision: MongoDB Atlas M0 Free Tier ($0/month)
# ------------------------------------------------------------------------------
# - Avoids MongoDB on EFS (unsafe for WiredTiger POSIX locks/fsync latency).
# - Avoids Amazon DocumentDB (~$200/month minimum, incompatible with a $100 credit).
# - Mongoose ^8.8.3 connects natively using mongodb+srv:// and system root CAs.
# - Sensitive connection strings are stored in AWS Secrets Manager (secrets.tf).
#
# Non-secret database metadata parameter (safe for inspection without exposing URI):
resource "aws_ssm_parameter" "database_provider" {
  name  = "/${local.name_prefix}/database/provider"
  type  = "String"
  value = "mongodb-atlas-m0-external"
}
