# Установка Managed RabbitMQ

Подготовьте Kubernetes с Crossplane 2.4+, Gator Dashboard и поставщиками OpenStack, Kubernetes Object и AnsibleRun. Neutron должен поддерживать перенаправление портов Floating IP. Проверьте Nova AZ, Ubuntu cloud image и Cinder types в каждом регионе. Для Cluster нужны три доступные AZ и готовые подсети одной проектной VPC. VM нужен утверждённый исходящий доступ к репозиториям Ubuntu и к реестру образов RabbitMQ.

Для режима **Из списка** проект должен видеть зарезервированные адреса Compute. Адрес должен быть свободен и принадлежать внешнему пулу региона, указанному в профиле. Учетным данным проектного ProviderConfig нужен доступ к чтению адреса и списка его перенаправлений в Neutron. Заказ создаёт правило TCP 5671 на выбранном IP. Правило удаляется вместе с заказом, адрес освобождается для повторного использования.

Получите отдельный Helm-архив Managed RabbitMQ и укажите профиль установки. Профиль перечисляет допущенные `projectNamespaces`, namespaced ProviderConfig региона, Ubuntu image, сеть Floating IP, зоны и разрешённые для виртуальных машин flavor IDs. Параметр `controller.image` указывает на образ runtime по digest. Для приватного реестра подготовьте pull Secret в служебном namespace и укажите `controller.imagePullSecrets`. Значения `profile.operatorCIDRs` должны содержать реальные адреса, с которых provider-ansible и runtime подключаются по SSH.

```sh
helm upgrade --install gator-rabbitmq "$RABBITMQ_CHART" \
  --kube-context "$GATOR_CONTEXT" --namespace gator-dashboard \
  --values "$RABBITMQ_PROFILE" --wait
kubectl --context "$GATOR_CONTEXT" wait --for=condition=Established --timeout=120s \
  xrd/rabbitmqclusters.rabbitmq.gatorstack.dev
kubectl --context "$GATOR_CONTEXT" -n gator-dashboard get product rabbitmq
```

Если в кластере установлен старый Kubernetes-вариант, спланируйте перенос данных. Чарт VM проверяет наличие прежнего XRD при установке и обновлении. Удаление прежнего релиза допустимо после проверки заказов и сохранения данных.

## Сеть и доступ

Composition создаёт отдельные порты VM в выбранной сети. Управляющие SSH-подключения используют отдельные Floating IP и доступны только из операторских CIDR. У заказа с внешним AMQPS клиентские Floating IP открывают только TCP 5671. Список разрешений проверяется и в Neutron, и в гостевой ОС. Приватный HTTPS-интерфейс брокеров на 15671 остаётся в проектной сети.

Назначьте продуктовую роль в namespace проекта. Для раскрытия credentials выдайте `get` на точное имя из `status.connectionSecretRef.name`. В примере замените имя Secret, namespace и группу действующими значениями.

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: rabbitmq-credentials
  namespace: demo-project
rules:
- apiGroups: ['']
  resources: [secrets]
  resourceNames: [rabbitmq-connection-secret]
  verbs: [get]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: rabbitmq-credentials
  namespace: demo-project
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: rabbitmq-credentials
subjects:
- apiGroup: rbac.authorization.k8s.io
  kind: Group
  name: project-app-admins
```

Если заказ долго настраивается, проверьте состояние XR, наблюдаемые OpenStack порты и VM, доступность выбранного Cinder type, наличие доступных Floating IP, SSH из операторской сети и состояние AnsibleRun в служебной области. Состояние **Доступен** требует готового bootstrap и подтверждения ожидаемого состава RabbitMQ.

Диски Cinder сохраняются после удаления заказа. Они могут содержать конфигурацию и данные RabbitMQ. Ограничьте доступ к оставшимся томам и используйте принятый порядок восстановления и удаления.

[Заказ и подключение](../user-guide/rabbitmq.md) · [Справочник API](../reference/rabbitmq.md)
