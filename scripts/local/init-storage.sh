#!/bin/sh
set -eu
awslocal s3api head-bucket --bucket shaaj-local-media 2>/dev/null || awslocal s3api create-bucket --bucket shaaj-local-media
awslocal s3api put-bucket-policy --bucket shaaj-local-media --policy '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":"*","Action":["s3:GetObject"],"Resource":["arn:aws:s3:::shaaj-local-media/*"]}]}'
