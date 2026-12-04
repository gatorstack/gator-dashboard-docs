# Обновление

## Переход к отдельным пакетам продуктов

Chart консоли 0.2 не содержит `catalog.products/pages/resources`, Home и
OpenStack runtime. Их поставляют отдельные [пакеты](product-packages.md).
Обычный upgrade прежнего монолитного release новым chart удалит его старые
объекты каталога, если их нет в новом manifest. Сначала перенесите конфигурацию.

Для сохранения ownership соберите umbrella chart с зависимостями консоли и
нужных продуктов и обновите им прежний release. Сохраните namespace и имена
Product, ProductResource, ProductPage, schema ConfigMap и ClusterRole. Values
консоли поместите под ключ зависимости `gator-dashboard`; catalog/role rules —
в соответствующие продуктовые зависимости. Проверьте Helm render до установки.
Такой способ сохраняет владельца объектов и не требует пересоздания заказов.

Для новой установки можно использовать отдельный release каждого продукта.
Не устанавливайте его поверх объектов, которыми владеет старый release:
сначала выполните контролируемую миграцию ownership. Смена CRD, release или
каталога не является основанием удалить пользовательские инфраструктурные CR.

## Подготовить обновление

Сохраните полный используемый values-файл и перечень внешних Secret/сертификатов.
Выберите chart и образ одной поставки. Проверьте изменения CRD и совместимость
настроек входа, ролей и схем страниц.

Перед установкой дождитесь успешных проверок выбранной ревизии в GitHub Actions.
Репозитории Gatorstack используют собственный Linux runner: состояние Queued
означает ожидание свободного runner, Offline — недоступность среды проверок.
Эти состояния не подтверждают готовность новой версии. Выбирайте опубликованный
артефакт с известной версией и digest после завершения проверок.

Не используйте настройки чужого окружения вместо своих: домены, issuer,
namespace credentials и назначения доступа относятся к вашей установке.
Массивы Helm заменяются целиком — сохраните весь каталог, меню и список ролей.

## Обновить CRD

Helm не обновляет уже установленные CRD из каталога `crds/`. Если схемы изменились,
из полученного комплекта Dashboard выполните:

```sh
oc --context "$GATOR_CONTEXT" apply -f charts/gator-dashboard/crds/
```

Для Dex и Cost используйте соответствующие каталоги их поставки. Перед
применением проверьте совместимость схемы с существующими объектами.

## Обновить release

Из каталога Dashboard:

```sh
helm upgrade --install gator-dashboard ./charts/gator-dashboard \
  --kube-context "$GATOR_CONTEXT" -n gator-dashboard \
  -f dashboard-values.yaml --wait --timeout 5m
helm --kube-context "$GATOR_CONTEXT" -n gator-dashboard history gator-dashboard
oc --context "$GATOR_CONTEXT" -n gator-dashboard rollout status deployment/gator-dashboard
```

После перезапуска Dashboard существующие сессии завершаются. Пользователям
нужно войти заново. Для внешних Secret Dex обновите их и выполните rollout,
если изменение не меняет checksum конфигурации Pod.

## Проверить результат

Проверьте HTTPS, вход, один разрешённый и один запрещённый проект, каталог,
квоты и изменённые разделы. Для IAM — список ролей и назначение/отзыв тестового
доступа. Проверьте готовность Pod и фактически запущенный образ, а не только
успешное завершение Helm.

## Откат

Выберите предыдущую ревизию из `helm history` и выполните:

```sh
helm --kube-context "$GATOR_CONTEXT" -n gator-dashboard rollback gator-dashboard REVISION --wait
```

Замените `REVISION` выбранным номером. Откат release не откатывает автоматически
CRD, внешние Secret и данные. Для Dex необходима совместимость его базы.
Для Cost возврат к writer версии 0.1 после перехода на минутный OpenMeter-учёт
требует отдельной миграции и не является обычным Helm rollback.

## Объединение VPC с Compute

Compute chart 0.4 включает все страницы прежнего VPC. Технический Product ID —
`iaas`, сетевые page/resource IDs `vpc-*` сохраняются. После обновления сервис
открывается через **Infrastructure → Compute**, а главная показывает одну карточку.
Старые адреса `/projects/<project>/products/vpc/pages/<page>` замените на
`/projects/<project>/products/iaas/pages/<page>`; автоматического redirect нет.

Если оба пакета находятся в одном umbrella release, обновите `gator-iaas` до
0.4, удалите dependency `gator-vpc` и сохраните прежние release/namespace.
Биллинг всего Compute включается `gator-iaas.billing.enabled`; прежний
`gator-vpc.billing` удаляется. До применения выполните Helm render/diff:
среди удалённых объектов ожидается только Product/vpc. ProductResource,
ProductPage, ConfigMap, ClusterRole, BillingBinding и MeteringPolicy должны
сохранить kind/namespace/name. После согласованного обновления проверьте их UID,
меню, создание сетей и прежние клиентские ресурсы. Обновление каталога не
требует переименования или пересоздания native CR/XR, Compositions и облачных данных.

Роли `iaas.*` объединяют вычислительные и сетевые права. Старые `vpc.*` сохраняют
прежний набор прав в группе «Compute · сети (совместимость)»; существующие
RoleBinding не получают от этого прав на ВМ. При выдаче объединённых ролей
проверьте требуемую область доступа. Для IP остаётся одна прежняя MeteringPolicy
и прежние charge keys; новое потребление маркируется iaas, исторические usage
и billing-записи не переписываются.

Если пакеты принадлежат разным Helm releases, сначала подготовьте отдельный
план передачи ownership. Нельзя просто удалить VPC release: это удалит его
каталоговые объекты. Сохраните манифесты и UID, удержите переносимые объекты в
исходном release, проверьте точный набор и ownership, передайте их целевому
release и только затем обновляйте Compute и очищайте старый release.
Безопасность этой процедуры зависит от фактического состояния установки.


## Выделение Compute в отдельный release

Актуальная поставка Compute находится в gatorstack/gator-compute. Самостоятельный
release не должен одновременно владеть объектами прежнего umbrella. Сохраните
Product/iaas, все страницы, ресурсы, роли и MeteringPolicy под прежними именами.
Смена пакета не является переносом инфраструктурных заказов на другие GVK.

Порядок перехода:

1. Сравните target manifest с точным набором Compute в установленном release.
   Допустима только смена Helm ownership; остальные объекты и Secrets неизменны.
   Зафиксируйте UID каждого переносимого объекта.
2. Обновите старый release, добавив `helm.sh/resource-policy: keep` только к
   переносимому набору. Проверьте аннотацию именно в сохранённом Helm manifest.
3. Обновите старый chart без Compute dependency. Проверьте, что объекты остались
   с прежними UID, а старый manifest больше их не отслеживает.
4. Установите chart gator-compute с прежними values и `--take-ownership`.
   Проверьте единственного владельца и сохранность всех UID. Снимите временный
   keep там, где он не предусмотрен новым chart.
5. Проверьте меню, действия, метрики, биллинг и существующие заказы. Следующие
   обновления Compute выполняйте отдельно от консоли.

Аннотация keep удерживает объект при удалении из release, но оставляет его без
владельца Helm до adoption. Сама `--take-ownership` не исключает объект из старого
release. Подробности: [Helm resource policy](https://helm.sh/docs/v3/howto/charts_tips_and_tricks/#tell-helm-not-to-uninstall-a-resource)
и [Helm ownership](https://docs.helm.sh/docs/v3/topics/advanced/#allow-helm-to-take-ownership-of-existing-resources).
При ошибке остановитесь на достигнутом этапе и сверяйте inventory; не удаляйте
release, CRD или клиентские CR ради повтора установки.
