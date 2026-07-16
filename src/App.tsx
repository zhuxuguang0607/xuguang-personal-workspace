import { useEffect, useMemo, useRef, useState } from 'react';
import {
  App,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Empty,
  Flex,
  Form,
  Input,
  InputNumber,
  Layout,
  List,
  Menu,
  Modal,
  Popconfirm,
  Progress,
  Select,
  Space,
  Tabs,
  Tag,
  TimePicker,
  Tooltip,
  Typography,
} from 'antd';
import {
  AimOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  HomeOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ProjectOutlined,
  ReloadOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { ProCard, StatisticCard } from '@ant-design/pro-card';
import dayjs, { Dayjs } from 'dayjs';
import 'dayjs/locale/zh-cn';

dayjs.locale('zh-cn');

const { Text, Title } = Typography;
const { Content, Sider } = Layout;
const STORE_KEY = 'xuguang-os-react-v3';
const PREVIOUS_STORE_KEY = 'focus-os-react-v3';
const LEGACY_KEY = 'oneday-workspace-v2';

type Priority = 'P0' | 'P1' | 'P2';
type Repeat = 'none' | 'daily' | 'weekly';

type Task = {
  id: string;
  title: string;
  priority: Priority;
  projectId: string;
  due: string;
  estimate: number;
  repeat: Repeat;
  repeatGenerated?: boolean;
  done: boolean;
  createdAt: string;
  completedAt?: string | null;
  actual?: number;
};

type Project = { id: string; name: string; due?: string };
type CalendarEvent = { id: string; title: string; start: string; location?: string };
type FocusRecord = { id: string; taskId: string; minutes: number; createdAt: string };
type Workspace = { tasks: Task[]; projects: Project[]; events: CalendarEvent[]; focus: FocusRecord[] };
type Editor = { type: 'task' | 'project' | 'event'; id?: string } | null;

const emptyWorkspace: Workspace = { tasks: [], projects: [], events: [], focus: [] };
const routes = [
  { path: '/today', name: '今日主页', icon: <HomeOutlined /> },
  { path: '/tasks', name: '任务清单', icon: <CheckCircleOutlined /> },
  { path: '/projects', name: '项目进度', icon: <ProjectOutlined /> },
  { path: '/schedule', name: '日程安排', icon: <ClockCircleOutlined /> },
  { path: '/review', name: '目标复盘', icon: <AimOutlined /> },
];

const uid = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const todayKey = () => dayjs().format('YYYY-MM-DD');
const normalize = (raw: Partial<Workspace> = {}): Workspace => ({
  tasks: Array.isArray(raw.tasks)
    ? raw.tasks.map((task) => ({ ...task, repeat: task.repeat ?? 'none', projectId: task.projectId ?? '', estimate: task.estimate ?? 30, priority: task.priority ?? 'P1' }))
    : [],
  projects: Array.isArray(raw.projects) ? raw.projects : [],
  events: Array.isArray(raw.events) ? raw.events : [],
  focus: Array.isArray(raw.focus) ? raw.focus : [],
});

function loadWorkspace() {
  try {
    const current = localStorage.getItem(STORE_KEY);
    if (current) return normalize(JSON.parse(current));
    const previous = localStorage.getItem(PREVIOUS_STORE_KEY);
    if (previous) return normalize(JSON.parse(previous));
    const legacy = localStorage.getItem(LEGACY_KEY);
    return legacy ? normalize(JSON.parse(legacy)) : emptyWorkspace;
  } catch {
    return emptyWorkspace;
  }
}

function XuguangOS() {
  const { message } = App.useApp();
  const [data, setData] = useState<Workspace>(loadWorkspace);
  const [pathname, setPathname] = useState('/today');
  const [siderCollapsed, setSiderCollapsed] = useState(() => window.innerWidth < 992);
  const [taskTab, setTaskTab] = useState<'pending' | 'completed'>('pending');
  const [editor, setEditor] = useState<Editor>(null);
  const [activeTimer, setActiveTimer] = useState<{ taskId: string; startedAt: number } | null>(null);
  const [timerTick, setTimerTick] = useState(Date.now());
  const [form] = Form.useForm();
  const [quickForm] = Form.useForm();
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => localStorage.setItem(STORE_KEY, JSON.stringify(data)), [data]);
  useEffect(() => {
    if (!activeTimer) return;
    const id = window.setInterval(() => setTimerTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeTimer]);

  const pending = useMemo(() => data.tasks.filter((task) => !task.done), [data.tasks]);
  const completed = useMemo(() => data.tasks.filter((task) => task.done), [data.tasks]);
  const todayTasks = useMemo(
    () => pending.filter((task) => !task.due || task.due <= todayKey()).sort((a, b) => a.priority.localeCompare(b.priority)),
    [pending],
  );
  const todayEvents = useMemo(
    () => data.events.filter((event) => dayjs(event.start).format('YYYY-MM-DD') === todayKey()),
    [data.events],
  );
  const weeklyCompleted = completed.filter((task) => task.completedAt && dayjs().diff(dayjs(task.completedAt), 'day') < 7);
  const weeklyFocus = data.focus.filter((record) => dayjs().diff(dayjs(record.createdAt), 'day') < 7);
  const focusMinutes = weeklyFocus.reduce((sum, record) => sum + record.minutes, 0);
  const focusTask = todayTasks[0];

  const updateData = (next: (value: Workspace) => Workspace) => setData((current) => next(current));
  const projectName = (id: string) => data.projects.find((project) => project.id === id)?.name || '收件箱';
  const elapsed = activeTimer ? Math.floor((timerTick - activeTimer.startedAt) / 1000) : 0;
  const timerText = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;

  const openEditor = (type: NonNullable<Editor>['type'], id?: string) => {
    setEditor({ type, id });
    const item = id
      ? type === 'task'
        ? data.tasks.find((task) => task.id === id)
        : type === 'project'
          ? data.projects.find((project) => project.id === id)
          : data.events.find((event) => event.id === id)
      : undefined;
    if (type === 'task') {
      const task = item as Task | undefined;
      form.setFieldsValue({
        title: task?.title,
        priority: task?.priority || 'P1',
        projectId: task?.projectId || '',
        due: dayjs(task?.due || todayKey()),
        estimate: task?.estimate || 30,
        repeat: task?.repeat || 'none',
      });
    } else if (type === 'project') {
      const project = item as Project | undefined;
      form.setFieldsValue({ name: project?.name, due: project?.due ? dayjs(project.due) : undefined });
    } else {
      const event = item as CalendarEvent | undefined;
      form.setFieldsValue({
        title: event?.title,
        date: dayjs(event?.start || undefined),
        time: event ? dayjs(event.start) : dayjs().hour(9).minute(0),
        location: event?.location,
      });
    }
  };

  const closeEditor = () => {
    setEditor(null);
    form.resetFields();
  };

  const saveEditor = (values: Record<string, string | number | Dayjs | undefined>) => {
    if (!editor) return;
    updateData((current) => {
      if (editor.type === 'task') {
        const taskValues: Omit<Task, 'id' | 'done' | 'createdAt'> = {
          title: String(values.title),
          priority: values.priority as Priority,
          projectId: String(values.projectId || ''),
          due: (values.due as Dayjs).format('YYYY-MM-DD'),
          estimate: Number(values.estimate || 30),
          repeat: values.repeat as Repeat,
        };
        return {
          ...current,
          tasks: editor.id
            ? current.tasks.map((task) => (task.id === editor.id ? { ...task, ...taskValues } : task))
            : [{ id: uid(), ...taskValues, done: false, createdAt: new Date().toISOString() }, ...current.tasks],
        };
      }
      if (editor.type === 'project') {
        const projectValues = { name: String(values.name), due: (values.due as Dayjs | undefined)?.format('YYYY-MM-DD') };
        return {
          ...current,
          projects: editor.id
            ? current.projects.map((project) => (project.id === editor.id ? { ...project, ...projectValues } : project))
            : [{ id: uid(), ...projectValues }, ...current.projects],
        };
      }
      const start = (values.date as Dayjs)
        .hour((values.time as Dayjs).hour())
        .minute((values.time as Dayjs).minute())
        .second(0)
        .toISOString();
      return {
        ...current,
        events: editor.id
          ? current.events.map((event) =>
              event.id === editor.id ? { ...event, title: String(values.title), start, location: String(values.location || '') } : event,
            )
          : [...current.events, { id: uid(), title: String(values.title), start, location: String(values.location || '') }],
      };
    });
    closeEditor();
    message.success('已保存');
  };

  const toggleTask = (task: Task) => {
    updateData((current) => {
      const completing = !task.done;
      const nextTasks = current.tasks.map((item) =>
        item.id === task.id ? { ...item, done: completing, completedAt: completing ? new Date().toISOString() : null } : item,
      );
      if (completing && task.repeat !== 'none' && !task.repeatGenerated) {
        const nextDue = dayjs(task.due || todayKey()).add(task.repeat === 'daily' ? 1 : 7, 'day').format('YYYY-MM-DD');
        const nextTask = { ...task, id: uid(), due: nextDue, done: false, completedAt: null, repeatGenerated: false, createdAt: new Date().toISOString() };
        return {
          ...current,
          tasks: [nextTask, ...nextTasks.map((item) => (item.id === task.id ? { ...item, repeatGenerated: true } : item))],
        };
      }
      return { ...current, tasks: nextTasks };
    });
  };

  const startOrFinishTimer = (task: Task) => {
    if (activeTimer?.taskId !== task.id) {
      setTimerTick(Date.now());
      setActiveTimer({ taskId: task.id, startedAt: Date.now() });
      return;
    }
    const minutes = Math.max(1, Math.round((Date.now() - activeTimer.startedAt) / 60000));
    updateData((current) => ({
      ...current,
      focus: [{ id: uid(), taskId: task.id, minutes, createdAt: new Date().toISOString() }, ...current.focus],
      tasks: current.tasks.map((item) => (item.id === task.id ? { ...item, actual: (item.actual || 0) + minutes } : item)),
    }));
    setActiveTimer(null);
    message.success(`已记录 ${minutes} 分钟专注`);
  };

  const removeTask = (id: string) => updateData((current) => ({ ...current, tasks: current.tasks.filter((task) => task.id !== id) }));
  const removeProject = (id: string) =>
    updateData((current) => ({
      ...current,
      projects: current.projects.filter((project) => project.id !== id),
      tasks: current.tasks.map((task) => (task.projectId === id ? { ...task, projectId: '' } : task)),
    }));
  const removeEvent = (id: string) => updateData((current) => ({ ...current, events: current.events.filter((event) => event.id !== id) }));

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify({ version: 3, exportedAt: new Date().toISOString(), data }, null, 2)], {
      type: 'application/json',
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `xuguang-os-${todayKey()}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    message.success('备份已导出');
  };

  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      setData(normalize(parsed.data || parsed));
      message.success('备份已恢复');
    } catch {
      message.error('备份文件无效');
    }
  };

  const headerExtra = [
    <Button key="backup" icon={<DownloadOutlined />} onClick={exportBackup}>备份</Button>,
    <Button key="new" type="primary" icon={<PlusOutlined />} onClick={() => openEditor('task')}>新建任务</Button>,
  ];

  const pageCopy: Record<string, { title: string; subtitle: string }> = {
    '/today': { title: '早上好，绪光', subtitle: '从最重要的一件事开始。' },
    '/tasks': { title: '任务清单', subtitle: '在待完成与已完成之间保持清晰。' },
    '/projects': { title: '项目进度', subtitle: '用任务完成度反映真实进展。' },
    '/schedule': { title: '日程安排', subtitle: '让任务和时间真正对齐。' },
    '/review': { title: '目标复盘', subtitle: '只回顾真实发生的工作。' },
  };

  const taskRow = (task: Task) => {
    const running = activeTimer?.taskId === task.id;
    return (
      <List.Item
        key={task.id}
        className="task-row"
        actions={[
          <Tooltip title={running ? '完成本次计时' : '开始计时'} key="timer">
            <Button
              type={running ? 'primary' : 'text'}
              size="small"
              icon={running ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
              onClick={() => startOrFinishTimer(task)}
            >
              {running ? timerText : '计时'}
            </Button>
          </Tooltip>,
          <Button key="edit" type="text" size="small" icon={<EditOutlined />} onClick={() => openEditor('task', task.id)} />,
          <Popconfirm key="delete" title="删除这个任务？" onConfirm={() => removeTask(task.id)}>
            <Button type="text" danger size="small" icon={<DeleteOutlined />} />
          </Popconfirm>,
        ]}
      >
        <List.Item.Meta
          avatar={<Checkbox checked={task.done} onChange={() => toggleTask(task)} />}
          title={
            <Flex align="center" gap={8} wrap>
              <Text strong delete={task.done}>{task.title}</Text>
              <Tag color={task.priority === 'P0' ? 'red' : task.priority === 'P1' ? 'blue' : 'default'}>{task.priority}</Tag>
            </Flex>
          }
          description={`${projectName(task.projectId)} · ${task.estimate} 分钟${task.repeat !== 'none' ? ` · ${task.repeat === 'daily' ? '每天' : '每周'}重复` : ''}${task.completedAt ? ` · 完成于 ${dayjs(task.completedAt).format('YYYY/M/D')}` : ''}`}
        />
      </List.Item>
    );
  };

  const HomePage = () => (
    <>
      <Card className="quick-card" styles={{ body: { padding: 8 } }}>
        <Form
          form={quickForm}
          layout="inline"
          className="quick-form"
          onFinish={(values) => {
            updateData((current) => ({
              ...current,
              tasks: [
                {
                  id: uid(), title: values.title, priority: values.priority || 'P1', projectId: values.projectId || '', due: todayKey(),
                  estimate: 30, repeat: 'none', done: false, createdAt: new Date().toISOString(),
                },
                ...current.tasks,
              ],
            }));
            quickForm.resetFields(['title']);
          }}
        >
          <Form.Item name="title" rules={[{ required: true }]} className="quick-title">
            <Input variant="borderless" prefix={<PlusOutlined />} placeholder="快速添加今天要完成的事…" />
          </Form.Item>
          <Form.Item name="projectId" initialValue=""><Select variant="borderless" options={[{ value: '', label: '无项目' }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]} /></Form.Item>
          <Form.Item name="priority" initialValue="P1"><Select variant="borderless" options={['P0', 'P1', 'P2'].map((value) => ({ value }))} /></Form.Item>
          <Button type="primary" htmlType="submit">添加</Button>
        </Form>
      </Card>

      <div className="focus-grid">
        <Card className="focus-card" variant="borderless">
          <Flex justify="space-between"><Text className="eyebrow">TODAY'S FOCUS</Text><Text className="focus-suggest">建议专注 {focusTask?.estimate || 30} 分钟</Text></Flex>
          {focusTask ? (
            <>
              <div className="focus-title-row">
                <Title level={2}>{focusTask.title}</Title>
                <Button
                  className="focus-timer"
                  type="primary"
                  icon={activeTimer?.taskId === focusTask.id ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
                  onClick={() => startOrFinishTimer(focusTask)}
                >
                  {activeTimer?.taskId === focusTask.id ? `完成计时 ${timerText}` : '开始专注'}
                </Button>
              </div>
              <Space size="large" wrap className="focus-meta">
                <Text>截止 <strong>{focusTask.due || '今天'}</strong></Text>
                <Text>优先级 <strong>{focusTask.priority}</strong></Text>
                <Text>已投入 <strong>{focusTask.actual || 0} 分钟</strong></Text>
              </Space>
              <Text className="focus-caption">一次只推进一件最重要的事</Text>
            </>
          ) : (
            <div className="focus-empty">
              <Title level={2}>今天还没有焦点任务</Title>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor('task')}>新建任务</Button>
            </div>
          )}
        </Card>
        <Card className="stats-card">
          <Text className="eyebrow dark">ACTUAL DATA</Text>
          <Title level={4}>真实工作记录</Title>
          <StatisticCard.Group direction="row">
            <StatisticCard statistic={{ title: '本周完成', value: weeklyCompleted.length }} />
            <StatisticCard statistic={{ title: '专注分钟', value: focusMinutes }} />
          </StatisticCard.Group>
          <Flex justify="space-between" className="stats-foot"><Text type="secondary">不使用主观精力分</Text><Text type="success">{pending.length ? '正在推进' : '节奏清空'}</Text></Flex>
        </Card>
      </div>

      <div className="dashboard-grid">
        <Card title="今日待完成" extra={<Button type="link" onClick={() => setPathname('/tasks')}>查看全部</Button>}>
          {todayTasks.length ? <List dataSource={todayTasks.slice(0, 4)} renderItem={taskRow} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="今天暂无待办" />}
        </Card>
        <Card title="进行中的项目" extra={<Button type="link" onClick={() => setPathname('/projects')}>项目看板</Button>}>
          {data.projects.length ? data.projects.slice(0, 3).map((project) => <ProjectLine key={project.id} project={project} tasks={data.tasks} />) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有项目" />}
        </Card>
        <Card title="今日日程" extra={<Button type="link" onClick={() => setPathname('/schedule')}>日历</Button>}>
          {todayEvents.length ? <List dataSource={todayEvents} renderItem={(event) => <List.Item><List.Item.Meta title={event.title} description={`${dayjs(event.start).format('HH:mm')} · ${event.location || '未设置地点'}`} /></List.Item>} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无日程" />}
        </Card>
      </div>

      <ProCard className="progress-strip" title={<Text className="eyebrow dark">REAL PROGRESS</Text>} gutter={12} wrap>
        <StatisticCard statistic={{ title: '待完成', value: pending.length }} />
        <StatisticCard statistic={{ title: '已完成', value: completed.length }} />
        <StatisticCard statistic={{ title: '进行中项目', value: data.projects.length }} />
        <StatisticCard statistic={{ title: '今日日程', value: todayEvents.length }} />
      </ProCard>
    </>
  );

  const TasksPage = () => (
    <Card className="page-card" title="任务清单">
      <Tabs
        className="left-tabs"
        activeKey={taskTab}
        onChange={(key) => setTaskTab(key as typeof taskTab)}
        items={[
          { key: 'pending', label: `待完成 ${pending.length}`, children: pending.length ? <List dataSource={pending} renderItem={taskRow} /> : <Empty description="没有待完成任务" /> },
          { key: 'completed', label: `已完成 ${completed.length}`, children: completed.length ? <List dataSource={completed} renderItem={taskRow} /> : <Empty description="还没有已完成任务" /> },
        ]}
      />
    </Card>
  );

  const ProjectsPage = () => (
    <Card className="page-card" title="项目进度" extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor('project')}>新建项目</Button>}>
      {data.projects.length ? (
        <div className="project-grid">
          {data.projects.map((project) => {
            const tasks = data.tasks.filter((task) => task.projectId === project.id);
            const done = tasks.filter((task) => task.done).length;
            const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
            return (
              <Card key={project.id} className="project-card" title={project.name} extra={<Space><Button type="text" icon={<EditOutlined />} onClick={() => openEditor('project', project.id)} /><Popconfirm title="删除项目？任务会移至收件箱" onConfirm={() => removeProject(project.id)}><Button type="text" danger icon={<DeleteOutlined />} /></Popconfirm></Space>}>
                <Text type="secondary">{done} / {tasks.length} 项任务完成</Text>
                <Progress percent={percent} showInfo={false} />
                <Text>{percent}%{project.due ? ` · ${project.due} 截止` : ''}</Text>
              </Card>
            );
          })}
        </div>
      ) : <Empty description="还没有项目" />}
    </Card>
  );

  const SchedulePage = () => (
    <Card className="page-card" title="日程安排" extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor('event')}>添加日程</Button>}>
      {data.events.length ? <List dataSource={[...data.events].sort((a, b) => a.start.localeCompare(b.start))} renderItem={(event) => <List.Item actions={[<Button key="edit" type="text" icon={<EditOutlined />} onClick={() => openEditor('event', event.id)} />, <Popconfirm key="delete" title="删除日程？" onConfirm={() => removeEvent(event.id)}><Button type="text" danger icon={<DeleteOutlined />} /></Popconfirm>]}><List.Item.Meta avatar={<ClockCircleOutlined />} title={event.title} description={`${dayjs(event.start).format('YYYY/M/D HH:mm')} · ${event.location || '未设置地点'}`} /></List.Item>} /> : <Empty description="暂无日程" />}
    </Card>
  );

  const ReviewPage = () => (
    <div className="review-grid">
      <StatisticCard statistic={{ title: '本周完成', value: weeklyCompleted.length }} />
      <StatisticCard statistic={{ title: '专注投入', value: focusMinutes, suffix: '分钟' }} />
      <StatisticCard statistic={{ title: '推进项目', value: new Set(weeklyCompleted.map((task) => task.projectId).filter(Boolean)).size }} />
      <Card className="review-note">
        <Text className="eyebrow">WEEKLY REVIEW</Text>
        <Title level={2}>{weeklyCompleted.length ? `本周完成 ${weeklyCompleted.length} 件任务` : '开始积累本周记录'}</Title>
        <Text>{weeklyCompleted.length ? `累计专注 ${focusMinutes} 分钟。下一步关注尚未完成的高优先级事项。` : '完成任务和专注计时后，这里会生成真实复盘。'}</Text>
      </Card>
      <Card title="数据安全" className="data-card">
        <Text type="secondary">数据默认保存在当前设备，建议定期备份。</Text>
        <Space><Button icon={<DownloadOutlined />} onClick={exportBackup}>导出备份</Button><Button type="primary" icon={<UploadOutlined />} onClick={() => importInput.current?.click()}>恢复备份</Button></Space>
      </Card>
    </div>
  );

  const content = pathname === '/today' ? <HomePage /> : pathname === '/tasks' ? <TasksPage /> : pathname === '/projects' ? <ProjectsPage /> : pathname === '/schedule' ? <SchedulePage /> : <ReviewPage />;

  return (
    <>
      <Layout className="app-layout" hasSider>
        <Sider
          className="workspace-sider"
          width={220}
          breakpoint="lg"
          collapsedWidth={0}
          collapsed={siderCollapsed}
          onCollapse={setSiderCollapsed}
          onBreakpoint={setSiderCollapsed}
        >
          <Brand />
          <Menu
            theme="dark"
            mode="inline"
            selectedKeys={[pathname]}
            onClick={({ key }) => { setPathname(key); if (window.innerWidth < 992) setSiderCollapsed(true); }}
            items={routes.map((route) => ({
              key: route.path,
              icon: route.icon,
              label: <span>{route.name}{route.path === '/tasks' && pending.length > 0 ? <span className="menu-count">{pending.length}</span> : null}</span>,
            }))}
          />
          <SidebarFooter completed={weeklyCompleted.length} minutes={focusMinutes} />
        </Sider>
        <Layout>
          <Content className="workspace-page">
            <header className="page-header">
              <div>
                <Text className="date-kicker">{dayjs().format('M月D日 dddd')}</Text>
                <Title level={1}>{pageCopy[pathname].title}</Title>
                <Text type="secondary">{pageCopy[pathname].subtitle}</Text>
              </div>
              <Space>{headerExtra}</Space>
            </header>
            <main className="workspace-content">{content}</main>
          </Content>
        </Layout>
      </Layout>

      <Modal
        open={Boolean(editor)}
        title={editor?.type === 'task' ? (editor.id ? '编辑任务' : '新建任务') : editor?.type === 'project' ? (editor.id ? '编辑项目' : '新建项目') : '添加日程'}
        onCancel={closeEditor}
        onOk={() => form.submit()}
        okText="保存"
      >
        <Form form={form} layout="vertical" onFinish={saveEditor} preserve={false}>
          {editor?.type === 'task' ? (
            <>
              <Form.Item name="title" label="任务内容" rules={[{ required: true }]}><Input /></Form.Item>
              <div className="form-grid"><Form.Item name="priority" label="优先级"><Select options={['P0', 'P1', 'P2'].map((value) => ({ value }))} /></Form.Item><Form.Item name="projectId" label="项目"><Select options={[{ value: '', label: '无项目' }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]} /></Form.Item></div>
              <div className="form-grid"><Form.Item name="due" label="截止日期"><DatePicker /></Form.Item><Form.Item name="estimate" label="预计分钟"><InputNumber min={5} step={5} /></Form.Item></div>
              <Form.Item name="repeat" label="重复"><Select options={[{ value: 'none', label: '不重复' }, { value: 'daily', label: '每天重复' }, { value: 'weekly', label: '每周重复' }]} /></Form.Item>
            </>
          ) : editor?.type === 'project' ? (
            <><Form.Item name="name" label="项目名称" rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="due" label="截止日期"><DatePicker /></Form.Item></>
          ) : (
            <><Form.Item name="title" label="日程名称" rules={[{ required: true }]}><Input /></Form.Item><div className="form-grid"><Form.Item name="date" label="日期" rules={[{ required: true }]}><DatePicker /></Form.Item><Form.Item name="time" label="时间" rules={[{ required: true }]}><TimePicker format="HH:mm" /></Form.Item></div><Form.Item name="location" label="地点"><Input /></Form.Item></>
          )}
        </Form>
      </Modal>
      <input ref={importInput} hidden type="file" accept="application/json,.json" onChange={(event) => importBackup(event.target.files?.[0])} />
    </>
  );
}

function ProjectLine({ project, tasks }: { project: Project; tasks: Task[] }) {
  const projectTasks = tasks.filter((task) => task.projectId === project.id);
  const completed = projectTasks.filter((task) => task.done).length;
  const percent = projectTasks.length ? Math.round((completed / projectTasks.length) * 100) : 0;
  return <div className="project-line"><Flex justify="space-between"><Text strong>{project.name}</Text><Text>{percent}%</Text></Flex><Progress percent={percent} showInfo={false} /></div>;
}

function Brand() {
  return <div className="brand"><div className="brand-mark">绪</div><div><strong>绪光 OS</strong><span>PERSONAL SYSTEM</span></div></div>;
}

function SidebarFooter({ completed, minutes }: { completed: number; minutes: number }) {
  return <div className="sidebar-footer"><div className="side-stats"><Text>本周真实记录</Text><Flex justify="space-between"><div><span>完成</span><strong>{completed}</strong></div><div><span>专注</span><strong>{minutes}m</strong></div></Flex></div><div className="profile"><div className="avatar">绪</div><div><strong>绪光</strong><span>数据保存在本设备</span></div></div></div>;
}

export default XuguangOS;
