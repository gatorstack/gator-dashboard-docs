# Проекты и квоты

Проект использует namespace и объект `Project` с фиксированным именем
`project`. При создании через консоль Dashboard также создаёт в том же
namespace запрос `ProjectProvisioning/project`. Выбранный Composition
задаёт зависимости, которые согласует Crossplane.

## Включить создание из консоли

Нужны Kubernetes с `ValidatingAdmissionPolicy` версии `v1`, Crossplane 2.4
и установленные функции выбранных профилей. Для нового проекта используйте
отдельный namespace. Существующие проекты продолжают использовать свои
`Project/project`, привязки ролей, квоты и данные.

1. Установите XRD `projectprovisionings.dashboard.gatorstack.dev` из комплекта
   Dashboard. Манифест поставляется в `example/project-provisioning/xrd.yaml`.
   Дождитесь `Established` у XRD и одноимённого CRD.

   ```sh
   oc --context "$GATOR_CONTEXT" apply -f example/project-provisioning/xrd.yaml
   oc --context "$GATOR_CONTEXT" wait --for=condition=Established --timeout=90s \
     xrd/projectprovisionings.dashboard.gatorstack.dev
   oc --context "$GATOR_CONTEXT" wait --for=condition=Established --timeout=90s \
     crd/projectprovisionings.dashboard.gatorstack.dev
   ```

2. Установите профили и их зависимости по инструкции поставщика.
   Предлагаемый в консоли Composition должен ссылаться на
   `dashboard.gatorstack.dev/v1alpha1 ProjectProvisioning` и иметь метку
   `dashboard.gatorstack.dev/project-composition: "true"`. Проверьте план
   ресурсов и права контроллеров перед публикацией. Namespaced XR владеет
   зависимостями в своём namespace. Для кластерных зависимостей используйте
   отдельный административный bootstrap с явно заданным жизненным циклом.
   Держите права изменения Composition и его pipeline у операторов платформы.
   В 2.4.4 появилась дополнительная проверка scope namespaced XR. В 2.4.3
   проверяйте состав каждого включаемого шаблона.
   [Crossplane 2.4.4](https://github.com/crossplane/crossplane/releases/tag/v2.4.4).
3. Обновите установленный Dashboard через Helm с рабочим webhook. В values
   задайте список разрешённых имён и точный username ServiceAccount
   Crossplane. В примере `team-standard` — имя уже установленного профиля.

   ```yaml
   webhook:
     enabled: true
   projectProvisioning:
     enabled: true
     compositions:
       - team-standard
     controllerUsername: system:serviceaccount:crossplane-system:crossplane
   ```

   Дождитесь доступности webhook. Проверьте, что Helm создал
   `ValidatingAdmissionPolicy` и `ValidatingAdmissionPolicyBinding`
   с именем релиза и суффиксом `-project-provisioning`. Проверьте, что policy
   не содержит предупреждений о типах в `status.typeChecking.expressionWarnings`,
   а пробный запрос с недоступным Composition отклоняется. Выдавайте права на
   создание только после установки admission policy и webhook.
4. Подготовьте новый активный namespace без `Project/project` и добавьте
   метку допуска. В примере ниже `project-creators` — группа из настроенного
   источника аутентификации. Примените манифест административным контекстом.
   Для другого namespace выдайте отдельные именные права на его чтение.

   ```yaml
   apiVersion: v1
   kind: Namespace
   metadata:
     name: team-a
     labels:
       dashboard.gatorstack.dev/project-provisioning: "true"
   ---
   apiVersion: rbac.authorization.k8s.io/v1
   kind: ClusterRole
   metadata:
     name: team-a-project-profile
   rules:
     - apiGroups: [""]
       resources: [namespaces]
       resourceNames: [team-a]
       verbs: [get]
     - apiGroups: [apiextensions.crossplane.io]
       resources: [compositions]
       resourceNames: [team-standard]
       verbs: [get]
   ---
   apiVersion: rbac.authorization.k8s.io/v1
   kind: ClusterRoleBinding
   metadata:
     name: team-a-project-profile
   roleRef:
     apiGroup: rbac.authorization.k8s.io
     kind: ClusterRole
     name: team-a-project-profile
   subjects:
     - apiGroup: rbac.authorization.k8s.io
       kind: Group
       name: project-creators
   ---
   apiVersion: rbac.authorization.k8s.io/v1
   kind: Role
   metadata:
     name: project-create
     namespace: team-a
   rules:
     - apiGroups: [dashboard.gatorstack.dev]
       resources: [projects, projectprovisionings]
       resourceNames: [project]
       verbs: [get]
     - apiGroups: [dashboard.gatorstack.dev]
       resources: [projects, projectprovisionings]
       verbs: [create]
   ---
   apiVersion: rbac.authorization.k8s.io/v1
   kind: RoleBinding
   metadata:
     name: project-create
     namespace: team-a
   roleRef:
     apiGroup: rbac.authorization.k8s.io
     kind: Role
     name: project-create
   subjects:
     - apiGroup: rbac.authorization.k8s.io
       kind: Group
       name: project-creators
   ```

   Обычный доступ к проекту и каталогу настраивается
   [отдельными правилами RBAC](rbac.md). Наблюдателям можно дать `get` на
   `ProjectProvisioning/project` через RoleBinding в namespace проекта.
5. Создайте проект из консоли и дождитесь готовности на главной. При ошибке
   проверьте состояние Project и XR от имени оператора.

   ```sh
   oc --context "$GATOR_CONTEXT" -n team-a get projects.dashboard.gatorstack.dev project
   oc --context "$GATOR_CONTEXT" -n team-a describe projectprovisionings.dashboard.gatorstack.dev project
   ```

   Проверьте условия `Synced` и `Ready`, события XR, выбранную ревизию
   Composition и дочерние ресурсы. По умолчанию ревизия закреплена политикой
   `Manual`. Повтор с исходными параметрами продолжает создание XR, если
   создание канонического Project уже прошло. Для повтора с изменёнными
   параметрами сначала разберите состояние созданных объектов.

## Создать проект из манифеста

Для проекта без провижининга используйте Namespace и канонический Project.

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: team-a
---
apiVersion: dashboard.gatorstack.dev/v1alpha1
kind: Project
metadata:
  name: project
  namespace: team-a
spec:
  name: Команда A
  description: Сервисы команды A
```

```sh
oc --context "$GATOR_CONTEXT" apply -f project.yaml
oc --context "$GATOR_CONTEXT" -n team-a get projects.dashboard.gatorstack.dev
```

Изменяйте отображаемое название в `spec.name`. Не переименовывайте объект:
CRD и webhook требуют `metadata.name: project`. Другой Project в этом namespace
создать нельзя. Доступ выдаётся отдельным [RoleBinding](rbac.md).

## Настроить квоту

Установите [Gator Quotas](quotas.md), создайте ClusterQuotaTemplate с правилами
по нужным GVK, затем добавьте к namespace аннотацию:

```sh
oc --context "$GATOR_CONTEXT" annotate namespace team-a quotas.gatorstack.dev/use-quotas=true
oc --context "$GATOR_CONTEXT" -n team-a get quotas.quotas.gatorstack.dev
```

Контроллер копирует подходящие шаблоны и ставит quota-copied=true. Дождитесь
этого маркера перед созданием ресурсов. Последующие изменения шаблонов не
переписывают существующие Quota; лимиты проекта меняются явно администратором.
Home / Квоты показывает план/факт, резервы и остаток из Quota.status.
Права get/list/watch Quota выдаются проектным RoleBinding.

## Удаление проекта

Консоль не запускает удаление. Удаление канонического Project убирает его из
обнаружения, а удаление namespace затрагивает все namespaced-объекты внутри.
Удаление `ProjectProvisioning/project` затрагивает его дочерние зависимости
и внешние ресурсы по правилам профиля. У Project и namespace собственный
жизненный цикл. История биллинга хранится отдельно от исходного CR.

Перед обслуживанием уберите метку допуска с namespace и проверьте UID
Project, дочерние ресурсы, их внешние идентификаторы, finalizers и политику
удаления. Планируйте очистку нагрузок, PVC и резервных копий отдельно.
Сохраняйте XRD и контроллеры до завершения обслуживания всех XR. Чтобы
закрыть новые запросы на уровне установки, очистите
`projectProvisioning.compositions` и оставьте `projectProvisioning.enabled: true`.
