# API Managed RabbitMQ

`rabbitmq.gatorstack.dev/v1alpha1`, `RabbitMQCluster`, namespaced. Заказ создаётся в namespace проекта. Crossplane Composition выполняет его через RabbitMQ Cluster Operator.

```yaml
apiVersion: rabbitmq.gatorstack.dev/v1alpha1
kind: RabbitMQCluster
metadata:
  name: events
  namespace: demo-project
spec:
  topology: cluster
  version: '4.4.1'
  environment: production
  hostClass: basic
  storageClass: default
  storageGiB: 10
  deletionProtection: true
```

| Поле `spec` | Назначение |
| --- | --- |
| `topology` | `single-node` или `cluster`, один или три брокера |
| `description`, `environment`, `tags` | Описание, окружение `testing`/`production` и метки заказа |
| `version`, `hostClass`, `storageClass` | Выбор из профиля установки |
| `storageGiB` | Размер PVC в GiB на каждый брокер |
| `zones` | Пустой список, одна зона для Single-node или три зоны для Cluster |
| `publicAccess`, `clientCIDRs` | Внешний доступ через AMQPS, требуется явный список IPv4 CIDR |
| `deletionProtection` | По умолчанию `true`, блокирует удаление через API и Dashboard |
| `heartbeatSeconds` | Heartbeat RabbitMQ, по умолчанию 60 секунд |
| `memoryWatermarkPercent`, `diskFreeLimitGiB` | Пороги остановки публикующих клиентов, по умолчанию 40% памяти и 2 GiB свободного места |

Топология, версия, классы хоста и диска, размер диска и зоны фиксируются при создании. В `status` доступны `phase`, `replicas`, `quorumStatus`, `endpoint`, `managementURL`, адреса публичного подключения и ссылки на CA ConfigMap и Secret. Проверяйте `status.conditions` перед подключением. Поля `spec.crossplane` поддерживает Crossplane.

[Настройки установки](../operator-manual/rabbitmq.md)
