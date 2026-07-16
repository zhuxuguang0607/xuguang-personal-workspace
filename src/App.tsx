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
  FolderOpenOutlined,
  HomeOutlined,
  PauseCircleOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ProjectOutlined,
  ReloadOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { StatisticCard } from '@ant-design/pro-card';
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

type ProjectStatus = 'active' | 'paused' | 'completed';
type Project = { id: string; name: string; description?: string; status?: ProjectStatus; due?: string };
type CalendarEvent = { id: string; title: string; start: string; location?: string };
type FocusRecord = { id: string; taskId: string; minutes: number; createdAt: string };
type Workspace = { tasks: Task[]; projects: Project[]; events: CalendarEvent[]; focus: FocusRecord[] };
type Editor = { type: 'task' | 'project' | 'event'; id?: string } | null;

const emptyWorkspace: Workspace = { tasks: [], projects: [], events: [], focus: [] };
const routes = [
  { path: '/today', name: '今日简报', icon: <HomeOutlined /> },
  { path: '/tasks', name: '任务清单', icon: <CheckCircleOutlined /> },
  { path: '/schedule', name: '日程安排', icon: <ClockCircleOutlined /> },
  { path: '/review', name: '目标复盘', icon: <AimOutlined /> },
];

const uid = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const todayKey = () => dayjs().format('YYYY-MM-DD');
const normalize = (raw: Partial<Workspace> = {}): Workspace => ({
  tasks: Array.isArray(raw.tasks)
    ? raw.tasks.map((task) => ({ ...task, repeat: task.repeat ?? 'none', projectId: task.projectId ?? '', estimate: task.estimate ?? 30, priority: task.priority ?? 'P1' }))
    : [],
  projects: Array.isArray(raw.projects)
    ? raw.projects.map((project) => ({ ...project, description: project.description ?? '', status: project.status ?? 'active' }))
    : [],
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
  const [projectFilter, setProjectFilter] = useState('all');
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
      form.setFieldsValue({
        name: project?.name,
        description: project?.description,
        status: project?.status || 'active',
        due: project?.due ? dayjs(project.due) : undefined,
      });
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
        const projectValues = {
          name: String(values.name),
          description: String(values.description || ''),
          status: values.status as ProjectStatus,
          due: (values.due as Dayjs | undefined)?.format('YYYY-MM-DD'),
        };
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

  const headerExtra = pathname === '/projects'
    ? [
        <Button key="tasks" onClick={() => setPathname('/tasks')}>返回任务</Button>,
        <Button key="new-project" type="primary" icon={<PlusOutlined />} onClick={() => openEditor('project')}>新建项目</Button>,
      ]
    : [<Button key="new" type="primary" icon={<PlusOutlined />} onClick={() => openEditor('task')}>新建任务</Button>];

  const pageCopy: Record<string, { title: string; subtitle: string }> = {
    '/today': { title: '今日工作简报', subtitle: '聚焦关键任务，用真实数据推进成果。' },
    '/tasks': { title: '任务中心', subtitle: '任务是唯一执行入口，项目只负责归类。' },
    '/projects': { title: '项目管理', subtitle: '维护任务的项目归属与基本信息。' },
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
              <Tag className="project-tag" icon={<FolderOpenOutlined />} color={task.projectId ? 'cyan' : 'default'}>{projectName(task.projectId)}</Tag>
              <Tag color={task.priority === 'P0' ? 'red' : task.priority === 'P1' ? 'blue' : 'default'}>{task.priority}</Tag>
            </Flex>
          }
          description={`${task.due ? `${dayjs(task.due).format('M月D日')}截止 · ` : ''}${task.estimate} 分钟${task.repeat !== 'none' ? ` · ${task.repeat === 'daily' ? '每天' : '每周'}重复` : ''}${task.completedAt ? ` · 完成于 ${dayjs(task.completedAt).format('YYYY/M/D')}` : ''}`}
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
            <Input variant="borderless" prefix={<PlusOutlined />} placeholder="新增任务，立即纳入今日执行清单…" />
          </Form.Item>
          <Form.Item name="projectId" initialValue=""><Select variant="borderless" options={[{ value: '', label: '无项目' }, ...data.projects.map((p) => ({ value: p.id, label: p.name }))]} /></Form.Item>
          <Form.Item name="priority" initialValue="P1"><Select variant="borderless" options={['P0', 'P1', 'P2'].map((value) => ({ value }))} /></Form.Item>
          <Button type="primary" htmlType="submit">添加</Button>
        </Form>
      </Card>

      <div className="focus-grid">
        <Card className="focus-card" variant="borderless">
          <Flex justify="space-between"><Text className="eyebrow">01 / TODAY'S PRIORITY</Text><Text className="focus-suggest">建议专注 {focusTask?.estimate || 30} 分钟</Text></Flex>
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
                <Text>项目 <strong>{projectName(focusTask.projectId)}</strong></Text>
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
          <Text className="eyebrow dark">02 / WEEKLY SNAPSHOT</Text>
          <Title level={4}>本周执行概览</Title>
          <StatisticCard.Group direction="row">
            <StatisticCard statistic={{ title: '本周完成', value: weeklyCompleted.length }} />
            <StatisticCard statistic={{ title: '专注分钟', value: focusMinutes }} />
          </StatisticCard.Group>
          <Flex justify="space-between" className="stats-foot"><Text type="secondary">不使用主观精力分</Text><Text type="success">{pending.length ? '正在推进' : '节奏清空'}</Text></Flex>
        </Card>
      </div>

      <div className="execution-grid">
        <Card title="03 / 今日任务" extra={<Space><Button type="link" onClick={() => setPathname('/projects')}>管理项目</Button><Button type="link" onClick={() => setPathname('/tasks')}>全部任务</Button></Space>}>
          {todayTasks.length ? <List dataSource={todayTasks.slice(0, 6)} renderItem={taskRow} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="今日任务已清空" />}
        </Card>
        <Card title="04 / 今日日程" extra={<Button type="link" onClick={() => setPathname('/schedule')}>查看日历</Button>}>
          {todayEvents.length ? <List dataSource={todayEvents} renderItem={(event) => <List.Item><List.Item.Meta title={event.title} description={`${dayjs(event.start).format('HH:mm')} · ${event.location || '未设置地点'}`} /></List.Item>} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无日程" />}
        </Card>
      </div>
    </>
  );

  const filteredPending = projectFilter === 'all' ? pending : pending.filter((task) => task.projectId === projectFilter);
  const filteredCompleted = projectFilter === 'all' ? completed : completed.filter((task) => task.projectId === projectFilter);

  const TasksPage = () => (
    <Card className="page-card" title="任务中心" extra={<Button icon={<ProjectOutlined />} onClick={() => setPathname('/projects')}>管理项目</Button>}>
      <Tabs
        className="left-tabs"
        activeKey={taskTab}
        onChange={(key) => setTaskTab(key as typeof taskTab)}
        tabBarExtraContent={
          <Select
            className="project-filter"
            value={projectFilter}
            onChange={setProjectFilter}
            options={[{ value: 'all', label: '全部项目' }, { value: '', label: '收件箱' }, ...data.projects.map((project) => ({ value: project.id, label: project.name }))]}
          />
        }
        items={[
          { key: 'pending', label: `待完成 ${filteredPending.length}`, children: filteredPending.length ? <List dataSource={filteredPending} renderItem={taskRow} /> : <Empty description="当前项目没有待完成任务" /> },
          { key: 'completed', label: `已完成 ${filteredCompleted.length}`, children: filteredCompleted.length ? <List dataSource={filteredCompleted} renderItem={taskRow} /> : <Empty description="当前项目还没有已完成任务" /> },
        ]}
      />
    </Card>
  );

  const ProjectsPage = () => (
    <Card className="page-card" title="项目资料" extra={<Text type="secondary">项目服务于任务归类，不单独执行</Text>}>
      {data.projects.length ? (
        <div className="project-grid">
          {data.projects.map((project) => {
            const tasks = data.tasks.filter((task) => task.projectId === project.id);
            const done = tasks.filter((task) => task.done).length;
            const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
            return (
              <Card key={project.id} className="project-card" title={<Space><span>{project.name}</span><Tag color={project.status === 'active' ? 'blue' : project.status === 'completed' ? 'green' : 'default'}>{project.status === 'active' ? '进行中' : project.status === 'completed' ? '已完成' : '已暂停'}</Tag></Space>} extra={<Space><Button type="text" icon={<EditOutlined />} onClick={() => openEditor('project', project.id)} /><Popconfirm title="删除项目？任务会移至收件箱" onConfirm={() => removeProject(project.id)}><Button type="text" danger icon={<DeleteOutlined />} /></Popconfirm></Space>}>
                <Text className="project-description" type="secondary">{project.description || '暂无项目说明'}</Text>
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
            <><Form.Item name="name" label="项目名称" rules={[{ required: true }]}><Input /></Form.Item><Form.Item name="description" label="项目说明"><Input.TextArea rows={3} placeholder="说明项目目标或边界" /></Form.Item><div className="form-grid"><Form.Item name="status" label="状态"><Select options={[{ value: 'active', label: '进行中' }, { value: 'paused', label: '已暂停' }, { value: 'completed', label: '已完成' }]} /></Form.Item><Form.Item name="due" label="截止日期"><DatePicker /></Form.Item></div></>
          ) : (
            <><Form.Item name="title" label="日程名称" rules={[{ required: true }]}><Input /></Form.Item><div className="form-grid"><Form.Item name="date" label="日期" rules={[{ required: true }]}><DatePicker /></Form.Item><Form.Item name="time" label="时间" rules={[{ required: true }]}><TimePicker format="HH:mm" /></Form.Item></div><Form.Item name="location" label="地点"><Input /></Form.Item></>
          )}
        </Form>
      </Modal>
      <input ref={importInput} hidden type="file" accept="application/json,.json" onChange={(event) => importBackup(event.target.files?.[0])} />
    </>
  );
}

function Brand() {
  return <div className="brand"><div className="brand-mark">绪</div><div><strong>绪光 OS</strong><span>PERSONAL SYSTEM</span></div></div>;
}

function SidebarFooter({ completed, minutes }: { completed: number; minutes: number }) {
  return <div className="sidebar-footer"><div className="side-stats"><Text>本周真实记录</Text><Flex justify="space-between"><div><span>完成</span><strong>{completed}</strong></div><div><span>专注</span><strong>{minutes}m</strong></div></Flex></div><div className="profile"><div className="avatar">绪</div><div><strong>绪光</strong><span>数据保存在本设备</span></div></div></div>;
}

export default XuguangOS;
