# Установка Managed Kafka на OpenStack

Managed Kafka поставляется из отдельного приватного репозитория
`gatorstack/gator-kafka`. Для установки нужны Kubernetes 1.32+, Crossplane 2.x,
CRD каталога Gator Dashboard и провайдеры Crossplane OpenStack, Kubernetes
и Ansible. В каждом разрешённом проекте должен быть настроен региональный
`ProviderConfig` с OpenStack application credential. Образ машин должен
использовать Ubuntu 24.04 и публиковать SSH host keys в консоль Nova через
cloud-init.

Укажите в values защищённый namespace, поддерживаемые регионы и зоны,
разрешённые флейворы, публичную сеть для управляющих Floating IP и CIDR
оператора. Флейворы должны быть опубликованы в каталоге Compute. Параметры
`composition.kubernetesServiceAccount` и `composition.secretReaders`
должны соответствовать ServiceAccount уже установленных провайдеров.

Настройте право чтения приватного образа контроллера через
`controller.imagePullSecrets`. Установите чарт в namespace каталога Dashboard.

```sh
helm upgrade --install gator-kafka ./gator-kafka-0.2.0.tgz \
  --kube-context "$GATOR_CONTEXT" --namespace gator-dashboard \
  --values kafka-values.yaml --wait
kubectl --context "$GATOR_CONTEXT" wait xrd/kafkaclusters.kafka.gatorstack.dev \
  --for=condition=Established --timeout=2m
```

Nova создаёт ВМ, Cinder предоставляет boot-тома и место под Kafka, Neutron
подключает выбранные подсети. Для управления через Ansible каждой ВМ выделяется
Floating IP с SSH-доступом из доверенных сетей платформы. Публикация брокерского
listener управляется отдельно, через `allowPublicAccess` и CIDR заказа.

Роли `kafka.auditor`, `kafka.viewer`, `kafka.editor` и `kafka.owner`
назначаются через RoleBinding проекта. Для раскрытия пароля выдайте `get`
на конкретный Secret из `KafkaCluster.status.connectionSecretRef.name`.

При диагностике смотрите `KafkaCluster.status.conditions`, private
`KafkaRuntime`, native `InstanceV2`, `PortV2`, `FloatingipV2` и
`AnsibleRun`. План размещения хранит UID и OpenStack identity выбранных
ресурсов. Изменение CIDR, числа хостов, дисков или версии выполняется отдельной
процедурой, поскольку в 0.2 эти параметры закреплены при заказе.

Миграция данных Kafka из чарта 0.1 на Strimzi требует отдельной процедуры.
Чарт 0.2 проверяет тип существующего XRD при установке. Перед переносом
существующих заказов согласуйте сохранение данных средствами Kafka.
