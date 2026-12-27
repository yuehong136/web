import { FormFieldType, type FormFieldConfig } from '../types'

export const getR2FormFields = (
  t: (key: string) => string,
): FormFieldConfig[] => [
  {
    label: t('datasource.connectorFields.r2AccountId'),
    name: 'config.credentials.account_id',
    type: FormFieldType.Text,
    required: true,
  },
  {
    label: t('datasource.connectorFields.r2AccessKeyId'),
    name: 'config.credentials.r2_access_key_id',
    type: FormFieldType.Text,
    required: true,
  },
  {
    label: t('datasource.connectorFields.r2SecretAccessKey'),
    name: 'config.credentials.r2_secret_access_key',
    type: FormFieldType.Password,
    required: true,
  },
  {
    label: t('datasource.connectorFields.bucketName'),
    name: 'config.bucket_name',
    type: FormFieldType.Text,
    required: true,
  },
]

export const getGoogleCloudStorageFormFields = (
  t: (key: string) => string,
): FormFieldConfig[] => [
  {
    label: t('datasource.connectorFields.gcsAccessKeyId'),
    name: 'config.credentials.access_key_id',
    type: FormFieldType.Text,
    required: true,
  },
  {
    label: t('datasource.connectorFields.gcsSecretAccessKey'),
    name: 'config.credentials.secret_access_key',
    type: FormFieldType.Password,
    required: true,
  },
  {
    label: t('datasource.connectorFields.bucketName'),
    name: 'config.bucket_name',
    type: FormFieldType.Text,
    required: true,
  },
]

export const getOciStorageFormFields = (
  t: (key: string) => string,
): FormFieldConfig[] => [
  {
    label: t('datasource.connectorFields.ociNamespace'),
    name: 'config.credentials.namespace',
    type: FormFieldType.Text,
    required: true,
  },
  {
    label: t('datasource.connectorFields.ociRegion'),
    name: 'config.credentials.region',
    type: FormFieldType.Text,
    required: true,
  },
  {
    label: t('datasource.connectorFields.ociAccessKeyId'),
    name: 'config.credentials.access_key_id',
    type: FormFieldType.Text,
    required: true,
  },
  {
    label: t('datasource.connectorFields.ociSecretAccessKey'),
    name: 'config.credentials.secret_access_key',
    type: FormFieldType.Password,
    required: true,
  },
  {
    label: t('datasource.connectorFields.bucketName'),
    name: 'config.bucket_name',
    type: FormFieldType.Text,
    required: true,
  },
]
