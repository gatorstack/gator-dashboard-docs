# Установка Managed Redis

Нужны Crossplane 2.x, OpenStack provider с namespaced API, Kubernetes provider
с namespaced Object API, Ansible provider и установленный Gator Dashboard.
Чарт поставляется в [репозитории Gator Redis](https://github.com/gatorstack/gator-redis).
Данные работают на Ubuntu VM, а adapter и API заказа — внутри Kubernetes.

Подготовьте `redis-values.yaml`. Для каждого региона задайте Glance image ID,
внешний пул Neutron, поддерживаемые зоны, существующие типы Cinder и UUID
доступных Nova flavors. Укажите проектные namespace и имена Secret, которые
используют их OpenStack ProviderConfig.

```yaml
vm:
  systemNamespace: gator-redis-system
  createSystemNamespace: false
  projectNamespaces: [my-project]
  controllerImage: ghcr.io/gatorstack/gator-redis-runtime:0.2.0
  imagePullSecrets: [{name: registry-pull}]
  kubernetesServiceAccount: provider-kubernetes
  ansibleServiceAccount: provider-ansible
  operatorCIDRs: [192.0.2.10/32]
  endpointDomain: redis.example.org
  flavorNamespace: gator-iaas-catalog
  regions:
    region-1:
      zones: [zone-a, zone-b, zone-c]
      imageID: 00000000-0000-4000-8000-000000000001
      externalNetworkName: external
      sshUser: ubuntu
      credentialSecret: openstack-region-1
      storageTypes: [SSD]
      flavorIDs: [00000000-0000-4000-8000-000000000002]
```

Создайте защищённый namespace и подготовьте image pull Secret штатным
механизмом. Убедитесь, что `vm.controllerImage` опубликован и доступен. Настройте
маршруты от Ansible и runtime до Floating IP и DNS для имён
`A-B-C-D.<endpointDomain>`, которые разрешаются в `A.B.C.D`. Закрытые адреса
разрешаются в private IP VM. При выключенных FQDN закрытые хосты рекламируют IP.

```sh
kubectl --context "$CONTEXT" cluster-info
kubectl --context "$CONTEXT" get providers.pkg.crossplane.io
helm upgrade --install gator-redis ./chart -f redis-values.yaml \
  --kube-context "$CONTEXT" -n gator-dashboard
kubectl --context "$CONTEXT" wait crd/redisclusters.redis.gatorstack.dev \
  --for=condition=Established --timeout=120s
kubectl --context "$CONTEXT" -n gator-redis-system rollout status deployment/gator-redis-runtime
```

Выдайте `redis.editor` для управления заказом и `redis.owner` для удаления.
Для подключения отдельно выдайте `get` к Secret из
`status.connectionSecretRef.name`. Служебные артефакты остаются в защищённом
namespace.

Для диагностики проверьте условия XR, RedisVMRuntime, связанные Crossplane
Object и AnsibleRun, а также Nova/Cinder/Neutron. Проверьте проектные квоты
на VM, порты, Floating IP и диски. Для закрытых VM Ansible подключается
через служебный port forward TCP/22. Клиенты используют VPC. TLS использует
CA каждого заказа. Планируйте замену сертификатов до истечения пятилетнего
срока. Сохраните RDB вне кластера, если копии должны пережить удаление заказа.

При обновлении с 0.1 сохраните Redis Operator, пока существуют прежние
Kubernetes-заказы. Чарт сохраняет их граф, а новые кластеры создаются на VM.
