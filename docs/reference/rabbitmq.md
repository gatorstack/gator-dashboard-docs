# API Managed RabbitMQ

`rabbitmq.gatorstack.dev/v1alpha1`, `RabbitMQCluster`, namespaced. Заказ создаётся в namespace проекта. Crossplane Composition выполняет его через OpenStack managed resources и Ansible.

```yaml
apiVersion: rabbitmq.gatorstack.dev/v1alpha1
kind: RabbitMQCluster
metadata:
  name: events
  namespace: demo-project
spec:
  topology: single-node
  version: '4.4.1'
  environment: production
  region: region-a
  network:
    name: apps-network
    namespace: demo-project
    uid: 00000000-0000-4000-8000-000000000001
  flavor:
    name: rabbitmq-2vcpu-4gib
    namespace: gator-iaas-catalog
    uid: 00000000-0000-4000-8000-000000000002
  hosts:
  - zone: region-a-1
    subnet:
      name: apps-network-az1
      namespace: demo-project
      uid: 00000000-0000-4000-8000-000000000003
  storageType: SSD
  storageGiB: 20
  deletionProtection: true
```

Замените регион, зону и ссылки на значения из проекта и каталога. Для Cluster укажите три элемента `hosts` с разными зонами и подсетями общей сети.

| Поле `spec` | Назначение |
| --- | --- |
| `topology` | `single-node` или `cluster`, один или три брокера |
| `description`, `environment`, `tags` | Описание, окружение `testing`/`production` и метки заказа |
| `region`, `flavor` | Регион и UID опубликованного класса VM |
| `network`, `hosts`, `securityGroups` | UID проектной сети, пары зона/подсеть и дополнительные группы этой сети |
| `version`, `storageType`, `storageGiB` | Версия RabbitMQ и тип/размер отдельного Cinder тома на каждый брокер |
| `publicAccess`, `clientCIDRs` | Внешний доступ AMQPS по отдельным Floating IP и список разрешённых клиентских IPv4 CIDR |
| `deletionProtection` | По умолчанию `true`, блокирует удаление через API и Dashboard |
| `heartbeatSeconds` | Heartbeat RabbitMQ, по умолчанию 60 секунд |
| `memoryWatermarkPercent`, `diskFreeLimitGiB` | Пороги остановки публикующих клиентов, по умолчанию 40% памяти и 2 GiB свободного места |

Топология, версия, размещение, доступ и параметры брокеров фиксируются при создании. В `status` доступны `phase`, `replicas`, адреса и зоны брокеров и ссылка на Secret подключения. Проверяйте `status.conditions` перед подключением. Поля `spec.crossplane` поддерживает Crossplane.

[Настройки установки](../operator-manual/rabbitmq.md)
