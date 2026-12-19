# 雅雅酱专用分数进度小屋

大耳狗主题的响应式分数追踪页面，包含目标总分和每日保底分数设置、每日记录新增/修改/删除、累计进度、剩余分数和完成日期估算。页面不提供注册或登录。

## 发布

仓库使用 GitHub Actions 发布到 GitHub Pages。请在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。之后推送到 `main` 会自动部署。默认公开地址为 `https://3170757261-cmd.github.io/ya-ya-score-tracker/`。

## 开启多设备云同步（Supabase）

云同步需要你自己的 Supabase 项目；仅有公开网站并不会自动创建云数据库。匿名模式下，知道网页地址的人可读写同一份记录，请不要存放敏感资料。

1. 在 Supabase 创建项目，并在 **Project Settings → API** 取得 Project URL 与 `anon`/publishable key（不要使用 `service_role` key）。
2. 在 Supabase SQL Editor 执行以下 SQL：

```sql
create table if not exists public.tracker_state (
  id text primary key,
  target integer not null check (target > 0),
  rate integer not null check (rate > 0),
  entries jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.tracker_state enable row level security;
grant select, insert, update on public.tracker_state to anon;
drop policy if exists "public tracker access" on public.tracker_state;
create policy "public tracker access" on public.tracker_state
  for all to anon
  using (true)
  with check (true);
```

3. 在网页底部的“多设备云同步”区域填写 Project URL 和 `anon`/publishable key，点击“连接并同步”。首次连接的设备初始化云端数据；之后其他设备输入相同的 URL 和 key 即可读取、更新共同记录。配置只保存在当前浏览器本地，不会写入仓库。

云端采用匿名公开读写规则，因此并非私密或抗滥用的数据库；仓库前端代码中也没有服务端密钥。不要把 Supabase `service_role` key 放入网页。
