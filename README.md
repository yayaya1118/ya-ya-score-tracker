# 雅雅酱专用分数进度小屋

大耳狗主题的响应式分数追踪网站。访客无需登录即可读取目标总分、每日保底分数、累计分数、历史记录、剩余分数和预计完成日期。只有指定的 Supabase Auth 管理员可以新增、修改或删除每日记录及修改目标。

## 数据库现状与保留

此前提供的数据库元数据中没有 `public` schema 的应用表；可见的是 Supabase 自带的 `auth`、`storage` 等系统 schema。仓库旧版 README 记录了应用表 `public.tracker_state`，字段为 `id text`、`target integer`、`rate integer`、`entries jsonb`、`updated_at timestamptz`，但当时没有可验证的线上表或记录。新的初始化脚本继续使用这些字段，并以 `CREATE TABLE IF NOT EXISTS` 创建表，不会删除表或数据。如果同名表已存在但列类型不符，脚本会报错停止，不会继续重设授权。

## 设置 Supabase 管理员和数据库

1. 在 Supabase Dashboard → **Authentication → Users** 创建管理员邮箱/密码用户。使用 Dashboard 创建，不要开放公开注册。创建后复制该用户的 **UID**。
2. 仓库中的 `supabase/init.sql` 已设置为管理员 UID `8ed9d52d-0fde-4772-b24b-fc3a01bc48dc`；直接在 SQL Editor 执行完整脚本即可。脚本仅创建缺失的 tracker 表；为该表启用 RLS，并重设该表的策略和表级 grants，不删除行数据。匿名 `anon` 只有 `SELECT`；`authenticated` 角色的新增、修改、删除策略均校验 `auth.uid()` 等于指定 UID。更换管理员账号时，必须先重新替换脚本中的三个策略 UID，再重新执行。
3. 确认 Email provider 已启用，并关闭公开注册（**Authentication → Providers → Email → Allow new users to sign up**）。只保留你自己在 Dashboard 创建的管理员账号。管理员在网站用该邮箱和密码登录。
4. 确认部署的网站域名已加入 **Authentication → URL Configuration → Redirect URLs**（例如 `https://yayaya1118.github.io/ya-ya-score-tracker/**`）。

## 配置网站连接

Supabase **Project URL** 和 **publishable/anon key** 是浏览器端公开配置，不是管理员凭据；绝不要放入 `service_role`/secret key。仓库已使用当前项目的公开 Project URL、publishable key 和管理员 UID 作为默认配置。访客打开页面后可直接匿名读取，管理员在自己的浏览器另外登录。公开配置也可在“连接公开进度”区域修改并保存在当前浏览器本地；发布端没有嵌入管理员密码或 service_role/secret key。

首次连接且云端还没有 `tracker_state` 记录时，访客只会看到“尚未初始化”；管理员登录后可显式初始化默认目标/当前本机数据。初始化只使用 `INSERT`，不会覆盖已有云端记录。管理员以后保存设置和每日记录时更新该单行的 `target`、`rate`、`entries`。删除某一天的日记是经 RLS 保护的 `UPDATE entries`；单行数据库的直接 `DELETE` 也仅授权给管理员。

## 权限核查

在 SQL Editor 检查 `public.tracker_state` 的策略：

```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'tracker_state'
order by policyname;
```

预期为一条 `SELECT` 策略（`anon`、`authenticated`）以及三条仅 `authenticated` 的 `INSERT`、`UPDATE`、`DELETE` 策略；后三者的 `USING`/`WITH CHECK` 均限定管理员 UID。检查表级 grants：

```sql
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'tracker_state'
  and grantee in ('anon', 'authenticated', 'PUBLIC')
order by grantee, privilege_type;
```

`anon` 应仅有 `SELECT`；`authenticated` 有读写权限，但 RLS 仅允许管理员 UID 实际执行写入。即使前端隐藏编辑控件，数据库 RLS 仍独立强制权限。GitHub Pages 公开网址为 <https://yayaya1118.github.io/ya-ya-score-tracker/>。
