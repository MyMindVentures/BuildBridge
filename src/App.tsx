import { useState, useEffect } from 'react';
import { auth, googleProvider, signInWithPopup, onAuthStateChanged, User, db, collection, query, where, onSnapshot, orderBy, doc, setDoc, updateDoc, deleteDoc, Timestamp, handleFirestoreError, OperationType, writeBatch } from './lib/firebase';
import { Project, Feature, AgentConfig, Documentation, FeatureStatus } from './types';
import { DEFAULT_AGENTS } from './constants';
import { LogIn, Plus, Layout, MessageSquare, Sparkles, List, FileText, Settings, ChevronLeft, Send, Check, X, Trash2, ExternalLink, Menu, LogOut, Search, Bell, User as UserIcon, Code2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Markdown from 'react-markdown';
import { format } from 'date-fns';
import { generateFeatureCard, generateDocumentation, suggestFeatures } from './services/geminiService';

// shadcn components
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

import CodingAgentTools from './components/CodingAgentTools';

type Screen = 'projects' | 'chat' | 'suggested' | 'list' | 'docs' | 'agents' | 'tools';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentScreen, setCurrentScreen] = useState<Screen>('projects');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [agentConfigs, setAgentConfigs] = useState<AgentConfig[]>([]);
  const [docs, setDocs] = useState<Documentation[]>([]);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Projects Listener
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'projects'), where('ownerId', '==', user.uid), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setProjects(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'projects'));
    return unsubscribe;
  }, [user]);

  // Project Data Listener
  useEffect(() => {
    if (!selectedProject) return;
    
    const featUnsub = onSnapshot(query(collection(db, `projects/${selectedProject.id}/features`), orderBy('createdAt', 'desc')), (snapshot) => {
      setFeatures(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Feature)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, `projects/${selectedProject.id}/features`));

    const agentUnsub = onSnapshot(collection(db, `projects/${selectedProject.id}/agentConfigs`), (snapshot) => {
      setAgentConfigs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AgentConfig)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, `projects/${selectedProject.id}/agentConfigs`));

    const docUnsub = onSnapshot(collection(db, `projects/${selectedProject.id}/documentation`), (snapshot) => {
      setDocs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Documentation)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, `projects/${selectedProject.id}/documentation`));

    return () => {
      featUnsub();
      agentUnsub();
      docUnsub();
    };
  }, [selectedProject]);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error("Login failed", err);
    }
  };

  const createProject = async (name: string, tagline: string, description: string) => {
    if (!user) return;
    const projectRef = doc(collection(db, 'projects'));
    const newProject: Project = {
      id: projectRef.id,
      name,
      tagline,
      description,
      ownerId: user.uid,
      createdAt: Timestamp.now(),
    };
    
    try {
      const batch = writeBatch(db);
      batch.set(projectRef, newProject);
      
      // Initialize default agents
      for (const agent of DEFAULT_AGENTS) {
        const agentRef = doc(collection(db, `projects/${projectRef.id}/agentConfigs`));
        batch.set(agentRef, { ...agent, id: agentRef.id, projectId: projectRef.id });
      }

      await batch.commit();
      setSelectedProject(newProject);
      setCurrentScreen('chat');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'projects');
    }
  };

  // Auto-initialize agents if missing
  useEffect(() => {
    if (!selectedProject || agentConfigs.length > 0 || loading) return;
    
    const initAgents = async () => {
      try {
        const batch = writeBatch(db);
        for (const agent of DEFAULT_AGENTS) {
          const agentRef = doc(collection(db, `projects/${selectedProject.id}/agentConfigs`));
          batch.set(agentRef, { ...agent, id: agentRef.id, projectId: selectedProject.id });
        }
        await batch.commit();
      } catch (err) {
        console.error("Failed to auto-initialize agents", err);
      }
    };

    // Small delay to ensure onSnapshot has a chance to return data
    const timer = setTimeout(() => {
      if (agentConfigs.length === 0) {
        initAgents();
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, [selectedProject, agentConfigs, loading]);

  if (loading) return <div className="h-screen w-screen flex items-center justify-center bg-stone-50">Loading...</div>;

  if (!user) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-background p-6 text-center">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full"
        >
          <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-lg shadow-primary/20">
            <Layout className="text-primary-foreground w-8 h-8" />
          </div>
          <h1 className="text-4xl font-bold text-foreground mb-4 tracking-tight">BuildBridge</h1>
          <p className="text-muted-foreground mb-10 text-lg">From app idea to build-ready feature cards. Collaborative AI for app thinkers.</p>
          <Button 
            size="lg"
            onClick={handleLogin}
            className="w-full py-6 text-lg rounded-xl shadow-xl shadow-primary/10 transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <LogIn className="mr-2 h-5 w-5" />
            Continue with Google
          </Button>
          <p className="mt-8 text-xs text-muted-foreground">
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-background flex flex-col overflow-hidden text-foreground font-sans">
      {/* Top Bar */}
      <header className="h-14 border-b border-border bg-card flex items-center justify-between px-4 shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center shadow-sm shadow-primary/20">
            <Layout className="text-primary-foreground w-4 h-4" />
          </div>
          <span className="font-bold text-lg tracking-tight hidden sm:block">BuildBridge</span>
          {selectedProject && (
            <div className="flex items-center gap-2 ml-2 pl-3 border-l border-border">
              <Badge variant="outline" className="font-medium bg-muted/50 border-none px-2 py-0.5 text-xs">
                {selectedProject.name}
              </Badge>
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground">
            <Bell size={18} />
          </Button>
          <Separator orientation="vertical" className="h-6 mx-1" />
          <DropdownMenu>
          <DropdownMenuTrigger render={
            <Button variant="ghost" className="relative h-8 w-8 rounded-full p-0">
              <Avatar className="h-8 w-8 border border-border">
                <AvatarImage src={user.photoURL || ''} alt={user.displayName || 'User'} />
                <AvatarFallback>{user.displayName?.charAt(0) || 'U'}</AvatarFallback>
              </Avatar>
            </Button>
          } />
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none">{user.displayName}</p>
                  <p className="text-xs leading-none text-muted-foreground">{user.email}</p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => { setSelectedProject(null); setCurrentScreen('projects'); }}>
                <Layout className="mr-2 h-4 w-4" />
                <span>All Projects</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setCurrentScreen('agents')}>
                <Settings className="mr-2 h-4 w-4" />
                <span>Settings</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => auth.signOut()} className="text-destructive focus:text-destructive">
                <LogOut className="mr-2 h-4 w-4" />
                <span>Log out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        {selectedProject && (
          <nav className="w-14 md:w-60 border-r border-border bg-card flex flex-col shrink-0 z-10">
            <div className="flex-1 py-4 flex flex-col gap-1 px-2">
              <NavButton 
                active={currentScreen === 'chat'} 
                onClick={() => setCurrentScreen('chat')} 
                icon={<MessageSquare size={18} />} 
                label="Chat" 
              />
              <NavButton 
                active={currentScreen === 'suggested'} 
                onClick={() => setCurrentScreen('suggested')} 
                icon={<Sparkles size={18} />} 
                label="Suggestions" 
                badge={features.filter(f => f.status === 'suggested').length}
              />
              <NavButton 
                active={currentScreen === 'list'} 
                onClick={() => setCurrentScreen('list')} 
                icon={<List size={18} />} 
                label="Features" 
              />
              <NavButton 
                active={currentScreen === 'docs'} 
                onClick={() => setCurrentScreen('docs')} 
                icon={<FileText size={18} />} 
                label="Documentation" 
              />
              <NavButton 
                active={currentScreen === 'tools'} 
                onClick={() => setCurrentScreen('tools')} 
                icon={<Code2 size={18} />} 
                label="Coding Tools" 
              />
              
              <div className="mt-auto space-y-1">
                <Separator className="my-2" />
                <NavButton 
                  active={currentScreen === 'agents'} 
                  onClick={() => setCurrentScreen('agents')} 
                  icon={<Settings size={18} />} 
                  label="Agent Settings" 
                />
                <NavButton 
                  active={false} 
                  onClick={() => { setSelectedProject(null); setCurrentScreen('projects'); }} 
                  icon={<ChevronLeft size={18} />} 
                  label="Switch Project" 
                />
              </div>
            </div>
          </nav>
        )}

        {/* Main Content Area */}
        <main className="flex-1 overflow-auto relative">
          <AnimatePresence mode="wait">
            {currentScreen === 'projects' && (
              <ProjectOverview 
                projects={projects} 
                onSelect={(p) => { setSelectedProject(p); setCurrentScreen('chat'); }} 
                onCreate={createProject}
              />
            )}
            {currentScreen === 'chat' && selectedProject && (
              <ChatInterface 
                project={selectedProject} 
                agentConfigs={agentConfigs}
                onCardGenerated={() => setCurrentScreen('suggested')}
              />
            )}
            {currentScreen === 'suggested' && selectedProject && (
              <SuggestedFeatures 
                project={selectedProject} 
                features={features.filter(f => f.status === 'suggested')}
                agentConfigs={agentConfigs}
              />
            )}
            {currentScreen === 'list' && selectedProject && (
              <FeatureList 
                project={selectedProject} 
                features={features.filter(f => f.status !== 'suggested')} 
              />
            )}
            {currentScreen === 'docs' && selectedProject && (
              <DocumentationScreen 
                project={selectedProject} 
                docs={docs}
                features={features.filter(f => f.status !== 'suggested')}
                agentConfigs={agentConfigs}
              />
            )}
            {currentScreen === 'agents' && selectedProject && (
              <AgentManagement 
                project={selectedProject} 
                configs={agentConfigs} 
              />
            )}
            {currentScreen === 'tools' && selectedProject && (
              <CodingAgentTools />
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

function NavButton({ active, onClick, icon, label, badge }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string, badge?: number }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-3 py-2 rounded-lg transition-all group relative w-full text-left",
        active 
          ? "bg-primary/10 text-primary font-semibold" 
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      )}
    >
      <span className={cn("shrink-0 transition-colors", active ? "text-primary" : "text-muted-foreground group-hover:text-accent-foreground")}>
        {icon}
      </span>
      <span className="hidden md:block text-sm">{label}</span>
      {badge !== undefined && badge > 0 && (
        <Badge variant={active ? "default" : "secondary"} className="ml-auto hidden md:flex h-5 min-w-5 px-1 items-center justify-center text-[10px]">
          {badge}
        </Badge>
      )}
    </button>
  );
}

// --- Screens ---

function ProjectOverview({ projects, onSelect, onCreate }: { projects: Project[], onSelect: (p: Project) => void, onCreate: (n: string, t: string, d: string) => void }) {
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [desc, setDesc] = useState('');

  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="p-6 md:p-10 max-w-7xl mx-auto w-full"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-1">Projects</h2>
          <p className="text-muted-foreground">Manage your app ideas and collaboration workspaces.</p>
        </div>
        
        <Dialog open={showModal} onOpenChange={setShowModal}>
          <DialogTrigger render={
            <Button size="lg" className="rounded-xl shadow-lg shadow-primary/10">
              <Plus className="mr-2 h-5 w-5" />
              New Project
            </Button>
          } />
          <DialogContent className="sm:max-w-[500px] rounded-2xl">
            <DialogHeader>
              <DialogTitle className="text-2xl">Create New Project</DialogTitle>
              <DialogDescription>
                Start a new workspace for your app idea.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-6 py-4">
              <div className="grid gap-2">
                <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Project Name</label>
                <Input 
                  value={name} 
                  onChange={e => setName(e.target.value)} 
                  placeholder="e.g. FitTrack" 
                  className="rounded-xl"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Tagline</label>
                <Input 
                  value={tagline} 
                  onChange={e => setTagline(e.target.value)} 
                  placeholder="e.g. Personal fitness companion" 
                  className="rounded-xl"
                />
              </div>
              <div className="grid gap-2">
                <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Description</label>
                <textarea 
                  value={desc} 
                  onChange={e => setDesc(e.target.value)} 
                  className="flex min-h-[100px] w-full rounded-xl border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                  placeholder="Briefly describe the app's purpose..." 
                  maxLength={200} 
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowModal(false)} className="rounded-xl">Cancel</Button>
              <Button onClick={() => { onCreate(name, tagline, desc); setShowModal(false); }} className="rounded-xl">Create Project</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {projects.map(p => (
          <motion.div 
            key={p.id}
            whileHover={{ y: -4 }}
            transition={{ duration: 0.2 }}
          >
            <Card 
              className="h-full cursor-pointer hover:shadow-xl hover:shadow-primary/5 transition-all border-border/50 group overflow-hidden flex flex-col"
              onClick={() => onSelect(p)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="w-10 h-10 bg-primary/5 rounded-xl flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                    <Layout className="text-primary w-5 h-5" />
                  </div>
                  <Badge variant="secondary" className="text-[10px] font-bold uppercase tracking-wider bg-muted/50 text-muted-foreground">
                    Project
                  </Badge>
                </div>
                <CardTitle className="text-xl group-hover:text-primary transition-colors line-clamp-1">{p.name}</CardTitle>
                <CardDescription className="line-clamp-2 text-sm leading-relaxed min-h-[40px]">
                  {p.tagline}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                <p className="text-xs text-muted-foreground line-clamp-3 italic">
                  "{p.description}"
                </p>
              </CardContent>
              <CardFooter className="pt-4 border-t border-border/50 bg-muted/20 flex items-center justify-between">
                <span className="text-[10px] font-medium text-muted-foreground">
                  Created {format(p.createdAt.toDate(), 'MMM d, yyyy')}
                </span>
                <div className="w-7 h-7 rounded-full bg-background border border-border flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground group-hover:border-primary transition-all">
                  <ChevronLeft className="rotate-180" size={14} />
                </div>
              </CardFooter>
            </Card>
          </motion.div>
        ))}
        
        {projects.length === 0 && (
          <div className="col-span-full py-24 flex flex-col items-center justify-center text-center border-2 border-dashed border-border rounded-3xl bg-muted/20">
            <div className="w-16 h-16 bg-background rounded-full flex items-center justify-center mb-6 shadow-sm">
              <Plus className="text-muted-foreground w-8 h-8" />
            </div>
            <h3 className="text-xl font-semibold mb-2">No projects yet</h3>
            <p className="text-muted-foreground max-w-sm mb-8">
              Create your first project to start generating features with BuildBridge.
            </p>
            <Button onClick={() => setShowModal(true)} variant="outline" className="rounded-xl">
              Create First Project
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function ChatInterface({ project, agentConfigs, onCardGenerated }: { project: Project, agentConfigs: AgentConfig[], onCardGenerated: () => void }) {
  const [messages, setMessages] = useState<{ role: 'user' | 'ai', text: string }[]>([]);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const requiredAgents = ['name-agent', 'desc-agent', 'coding-agent', 'ui-agent'];
  const hasRequiredAgents = requiredAgents.every(type => agentConfigs.some(c => c.agentType === type));

  const handleSend = async () => {
    if (!input.trim() || isGenerating || !hasRequiredAgents) return;
    
    const userMsg = input;
    setInput('');
    setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setIsGenerating(true);

    try {
      const card = await generateFeatureCard(agentConfigs, userMsg, project.id);
      const featureRef = doc(collection(db, `projects/${project.id}/features`));
      await setDoc(featureRef, {
        ...card,
        id: featureRef.id,
        createdAt: Timestamp.now(),
      });
      
      setMessages(prev => [...prev, { role: 'ai', text: `I've generated a new feature card: **${card.title}**. You can review it in the Suggested Features screen.` }]);
      onCardGenerated();
    } catch (err) {
      console.error(err);
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, `projects/${project.id}/features`);
      }
      setMessages(prev => [...prev, { role: 'ai', text: "Sorry, I encountered an error while generating the feature card." }]);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="h-full flex flex-col bg-background"
    >
      <ScrollArea className="flex-1 p-6">
        <div className="max-w-3xl mx-auto space-y-8 py-10">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center text-center py-20">
              <div className="w-20 h-20 bg-primary/5 rounded-3xl flex items-center justify-center mb-6 shadow-inner">
                <MessageSquare className="text-primary w-10 h-10" />
              </div>
              <h3 className="text-2xl font-bold mb-3 tracking-tight">Describe your next feature</h3>
              <p className="text-muted-foreground max-w-sm leading-relaxed">
                Tell me what you want to build, and I'll chain my agents to create a full feature spec for you.
              </p>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-10 w-full max-w-lg text-left">
                {['User authentication with social login', 'Real-time chat with emojis', 'Dashboard with interactive charts', 'Dark mode toggle with system sync'].map((hint, i) => (
                  <button 
                    key={i}
                    onClick={() => setInput(hint)}
                    className="p-3 text-xs bg-card border border-border rounded-xl hover:border-primary/50 hover:bg-primary/5 transition-all text-muted-foreground hover:text-foreground text-left"
                  >
                    "{hint}"
                  </button>
                ))}
              </div>
            </div>
          )}
          
          {messages.map((m, i) => (
            <motion.div 
              key={i} 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn("flex gap-4", m.role === 'user' ? "flex-row-reverse" : "flex-row")}
            >
              <Avatar className={cn("h-8 w-8 shrink-0 border border-border", m.role === 'user' ? "bg-primary" : "bg-card")}>
                {m.role === 'user' ? (
                  <AvatarFallback className="bg-primary text-primary-foreground text-[10px] font-bold">ME</AvatarFallback>
                ) : (
                  <AvatarFallback className="bg-card text-primary text-[10px] font-bold">AI</AvatarFallback>
                )}
              </Avatar>
              <div className={cn(
                "max-w-[85%] px-5 py-3.5 rounded-2xl text-sm leading-relaxed shadow-sm",
                m.role === 'user' 
                  ? "bg-primary text-primary-foreground rounded-tr-none" 
                  : "bg-card border border-border text-foreground rounded-tl-none"
              )}>
                <div className="prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-pre:bg-muted prose-pre:text-muted-foreground prose-code:text-primary">
                  <Markdown>{m.text}</Markdown>
                </div>
              </div>
            </motion.div>
          ))}
          
          {isGenerating && (
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="flex gap-4"
            >
              <Avatar className="h-8 w-8 shrink-0 border border-border bg-card">
                <AvatarFallback className="bg-card text-primary text-[10px] font-bold">AI</AvatarFallback>
              </Avatar>
              <div className="bg-card border border-border px-5 py-4 rounded-2xl rounded-tl-none flex items-center gap-1.5 shadow-sm">
                <motion.div animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1 }} className="w-1.5 h-1.5 bg-primary rounded-full" />
                <motion.div animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className="w-1.5 h-1.5 bg-primary rounded-full" />
                <motion.div animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className="w-1.5 h-1.5 bg-primary rounded-full" />
              </div>
            </motion.div>
          )}
        </div>
      </ScrollArea>
      
      <div className="p-6 border-t border-border bg-card">
        <div className="max-w-4xl mx-auto">
          {!hasRequiredAgents && (
            <div className="mb-4 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-amber-600 text-xs flex items-center gap-2 animate-pulse">
              <Sparkles size={14} />
              AI Agents are still initializing. Please wait a moment...
            </div>
          )}
          <div className="relative group">
            <Input 
              value={input} 
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSend()}
              disabled={!hasRequiredAgents || isGenerating}
              placeholder={hasRequiredAgents ? "Describe a feature (e.g. 'User profile with avatar upload')" : "Initializing agents..."} 
              className="w-full pl-6 pr-14 py-7 bg-background border-border rounded-2xl focus-visible:ring-primary/20 focus-visible:border-primary transition-all text-base shadow-lg shadow-primary/5"
            />
            <Button 
              size="icon"
              onClick={handleSend}
              disabled={!input.trim() || isGenerating || !hasRequiredAgents}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-10 w-10 rounded-xl shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95"
            >
              <Send size={18} />
            </Button>
          </div>
          <p className="mt-3 text-[10px] text-center text-muted-foreground uppercase tracking-widest font-semibold opacity-50">
            Powered by Gemini Multi-Agent Chain
          </p>
        </div>
      </div>
    </motion.div>
  );
}

function SuggestedFeatures({ project, features, agentConfigs }: { project: Project, features: Feature[], agentConfigs: AgentConfig[] }) {
  const [isGeneratingMore, setIsGeneratingMore] = useState(false);
  const suggested = features.filter(f => f.status === 'suggested');

  const approve = async (f: Feature) => {
    try {
      await updateDoc(doc(db, `projects/${project.id}/features/${f.id}`), {
        status: 'todo',
        approvedAt: Timestamp.now()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}/features/${f.id}`);
    }
  };

  const reject = async (f: Feature) => {
    try {
      await deleteDoc(doc(db, `projects/${project.id}/features/${f.id}`));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${project.id}/features/${f.id}`);
    }
  };

  const generateMore = async () => {
    setIsGeneratingMore(true);
    try {
      const suggestions = await suggestFeatures(agentConfigs, features);
      for (const s of suggestions) {
        const ref = doc(collection(db, `projects/${project.id}/features`));
        await setDoc(ref, { ...s, id: ref.id, projectId: project.id, status: 'suggested', createdAt: Timestamp.now() });
      }
    } catch (err) {
      console.error(err);
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, `projects/${project.id}/features`);
      }
    } finally {
      setIsGeneratingMore(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="p-6 md:p-10 max-w-7xl mx-auto w-full"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-4">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-1">Suggested Features</h2>
          <p className="text-muted-foreground">Review AI-generated feature specs and add them to your roadmap.</p>
        </div>
        <Button 
          onClick={generateMore}
          disabled={isGeneratingMore}
          size="lg"
          className="rounded-xl shadow-lg shadow-primary/10"
        >
          <Sparkles className="mr-2 h-5 w-5" />
          {isGeneratingMore ? 'Analyzing Gaps...' : 'Generate More'}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {suggested.map(f => (
          <motion.div key={f.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
            <Card className="h-full flex flex-col border-border/50 shadow-lg shadow-primary/5 overflow-hidden">
              <CardHeader className="bg-muted/30 pb-4">
                <div className="flex items-center justify-between mb-2">
                  <Badge variant="outline" className="bg-background/50 border-primary/20 text-primary font-semibold">
                    Draft Spec
                  </Badge>
                  <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                    {format(f.createdAt.toDate(), 'MMM d, HH:mm')}
                  </span>
                </div>
                <CardTitle className="text-2xl tracking-tight">{f.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex-1 py-6 space-y-6">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">User Story</h4>
                  <p className="text-sm leading-relaxed text-foreground/80">{f.description}</p>
                </div>
                
                <Separator className="bg-border/50" />
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                      <Settings size={14} className="text-primary" />
                      Logic & API
                    </h4>
                    <div className="prose prose-xs text-xs text-foreground/70 leading-relaxed">
                      <Markdown>{f.codingPrompt}</Markdown>
                    </div>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                      <Sparkles size={14} className="text-accent" />
                      UI & UX
                    </h4>
                    <div className="prose prose-xs text-xs text-foreground/70 leading-relaxed">
                      <Markdown>{f.uiPrompt}</Markdown>
                    </div>
                  </div>
                </div>
              </CardContent>
              <CardFooter className="p-6 bg-muted/30 border-t border-border/50 flex gap-3">
                <Button 
                  variant="outline" 
                  onClick={() => reject(f)} 
                  className="flex-1 rounded-xl border-destructive/20 text-destructive hover:bg-destructive/10 hover:text-destructive transition-all"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Discard
                </Button>
                <Button 
                  onClick={() => approve(f)} 
                  className="flex-1 rounded-xl shadow-lg shadow-primary/20 transition-all hover:scale-[1.02]"
                >
                  <Check className="mr-2 h-4 w-4" />
                  Approve to Roadmap
                </Button>
              </CardFooter>
            </Card>
          </motion.div>
        ))}
        
        {suggested.length === 0 && !isGeneratingMore && (
          <div className="col-span-full py-32 flex flex-col items-center justify-center text-center border-2 border-dashed border-border rounded-3xl bg-muted/20">
            <div className="w-16 h-16 bg-background rounded-full flex items-center justify-center mb-6 shadow-sm">
              <Sparkles className="text-muted-foreground w-8 h-8" />
            </div>
            <h3 className="text-xl font-semibold mb-2">No suggestions yet</h3>
            <p className="text-muted-foreground max-w-sm">
              Use the Chat interface to describe a feature, and I'll generate suggestions here.
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function FeatureList({ project, features }: { project: Project, features: Feature[] }) {
  const columns: FeatureStatus[] = ['todo', 'in-progress', 'done'];

  const updateStatus = async (f: Feature, status: FeatureStatus) => {
    try {
      await updateDoc(doc(db, `projects/${project.id}/features/${f.id}`), { status });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}/features/${f.id}`);
    }
  };

  const deleteFeature = async (f: Feature) => {
    try {
      await deleteDoc(doc(db, `projects/${project.id}/features/${f.id}`));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `projects/${project.id}/features/${f.id}`);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="h-full flex flex-col overflow-hidden bg-muted/30"
    >
      <div className="p-6 md:p-10 shrink-0">
        <h2 className="text-3xl font-bold tracking-tight mb-1">Feature Roadmap</h2>
        <p className="text-muted-foreground">Track the progress of your approved features.</p>
      </div>

      <div className="flex-1 overflow-x-auto p-6 md:p-10 pt-0">
        <div className="flex gap-6 h-full min-w-[900px]">
          {columns.map(status => (
            <div key={status} className="flex-1 flex flex-col min-w-[300px] bg-muted/50 rounded-2xl border border-border/50 overflow-hidden">
              <div className="p-4 flex items-center justify-between bg-background/50 border-b border-border/50">
                <div className="flex items-center gap-2">
                  <div className={cn(
                    "w-2 h-2 rounded-full",
                    status === 'todo' ? "bg-slate-400" : status === 'in-progress' ? "bg-primary" : "bg-emerald-500"
                  )} />
                  <h3 className="font-bold text-sm uppercase tracking-widest text-muted-foreground">
                    {status.replace('-', ' ')}
                  </h3>
                </div>
                <Badge variant="secondary" className="bg-background/80 border-border/50 text-[10px] h-5">
                  {features.filter(f => f.status === status).length}
                </Badge>
              </div>
              
              <ScrollArea className="flex-1 p-3">
                <div className="space-y-3">
                  {features.filter(f => f.status === status).map(f => (
                    <motion.div key={f.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                      <Card className="group border-border/50 shadow-sm hover:shadow-md transition-all cursor-default overflow-hidden">
                        <CardHeader className="p-4 pb-2">
                          <CardTitle className="text-sm font-semibold group-hover:text-primary transition-colors leading-tight">
                            {f.title}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="p-4 pt-0">
                          <p className="text-xs text-muted-foreground line-clamp-2 mb-4 leading-relaxed">
                            {f.description}
                          </p>
                          
                          <div className="flex items-center justify-between gap-2">
                            <DropdownMenu>
                              <DropdownMenuTrigger render={<Button variant="outline" size="sm" className="h-7 text-[10px] px-2 rounded-lg bg-background/50 border-border/50">Move to <ChevronLeft className="rotate-270 ml-1" size={10} /></Button>} />
                              <DropdownMenuContent align="start" className="w-40">
                                {columns.filter(c => c !== status).map(c => (
                                  <DropdownMenuItem key={c} onClick={() => updateStatus(f, c)}>
                                    {c.replace('-', ' ')}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                            
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              onClick={() => deleteFeature(f)}
                              className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10 opacity-0 group-hover:opacity-100 transition-all rounded-lg"
                            >
                              <Trash2 size={12} />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </motion.div>
                  ))}
                  
                  {features.filter(f => f.status === status).length === 0 && (
                    <div className="py-10 text-center border border-dashed border-border/50 rounded-xl bg-background/20">
                      <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Empty</p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function DocumentationScreen({ project, docs, features, agentConfigs }: { project: Project, docs: Documentation[], features: Feature[], agentConfigs: AgentConfig[] }) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const nocoderDoc = docs.find(d => d.type === 'nocoder');
  const devDoc = docs.find(d => d.type === 'dev');

  const sync = async () => {
    setIsSyncing(true);
    try {
      const nocoderContent = await generateDocumentation(agentConfigs, features, 'nocoder');
      const devContent = await generateDocumentation(agentConfigs, features, 'dev');

      const saveDoc = async (type: 'nocoder' | 'dev', content: string) => {
        try {
          const existing = docs.find(d => d.type === type);
          const ref = existing ? doc(db, `projects/${project.id}/documentation/${existing.id}`) : doc(collection(db, `projects/${project.id}/documentation`));
          await setDoc(ref, {
            id: ref.id,
            projectId: project.id,
            type,
            content,
            lastSync: Timestamp.now()
          }, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `projects/${project.id}/documentation`);
        }
      };

      await saveDoc('nocoder', nocoderContent);
      await saveDoc('dev', devContent);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSyncing(false);
    }
  };

  const copy = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopied(type);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="h-full flex flex-col bg-background"
    >
      <div className="p-6 md:p-10 border-b border-border bg-card flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-1">Documentation</h2>
          <p className="text-muted-foreground">Auto-generated specs for stakeholders and developers.</p>
        </div>
        <Button 
          onClick={sync} 
          disabled={isSyncing || features.length === 0}
          className="rounded-xl shadow-lg shadow-primary/10 min-w-[160px]"
        >
          {isSyncing ? (
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }}>
              <Sparkles className="h-4 w-4" />
            </motion.div>
          ) : (
            <Sparkles className="mr-2 h-4 w-4" />
          )}
          {isSyncing ? 'Generating...' : 'Regenerate All'}
        </Button>
      </div>

      <div className="flex-1 overflow-hidden p-6 md:p-10">
        <Tabs defaultValue="nocoder" className="h-full flex flex-col">
          <TabsList className="grid w-full max-w-md grid-cols-2 mb-8 rounded-xl p-1 bg-muted">
            <TabsTrigger value="nocoder" className="rounded-lg py-2">No-Coder Overview</TabsTrigger>
            <TabsTrigger value="dev" className="rounded-lg py-2">Developer Specs</TabsTrigger>
          </TabsList>
          
          <TabsContent value="nocoder" className="flex-1 overflow-hidden mt-0">
            <Card className="h-full flex flex-col border-border/50 shadow-sm overflow-hidden relative group">
              {nocoderDoc && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => copy(nocoderDoc.content, 'nocoder')}
                  className="absolute top-4 right-4 z-10 rounded-lg bg-background/80 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  {copied === 'nocoder' ? <Check className="h-3 w-3 mr-1" /> : <FileText className="h-3 w-3 mr-1" />}
                  {copied === 'nocoder' ? 'Copied' : 'Copy'}
                </Button>
              )}
              <ScrollArea className="flex-1 p-8">
                {nocoderDoc ? (
                  <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:tracking-tight prose-headings:font-bold prose-p:text-muted-foreground prose-p:leading-relaxed">
                    <Markdown>{nocoderDoc.content}</Markdown>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center py-20">
                    <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                      <FileText className="text-muted-foreground w-8 h-8 opacity-40" />
                    </div>
                    <p className="text-muted-foreground font-medium">No documentation generated yet.</p>
                    <p className="text-xs text-muted-foreground/60 mt-1">Click "Regenerate All" to build your project specs.</p>
                  </div>
                )}
              </ScrollArea>
              {nocoderDoc && (
                <CardFooter className="py-3 px-6 bg-muted/30 border-t border-border/50 text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                  Last synced: {format(nocoderDoc.lastSync.toDate(), 'MMM d, HH:mm')}
                </CardFooter>
              )}
            </Card>
          </TabsContent>
          
          <TabsContent value="dev" className="flex-1 overflow-hidden mt-0">
            <Card className="h-full flex flex-col border-border/50 shadow-sm overflow-hidden relative group">
              {devDoc && (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => copy(devDoc.content, 'dev')}
                  className="absolute top-4 right-4 z-10 rounded-lg bg-background/80 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  {copied === 'dev' ? <Check className="h-3 w-3 mr-1" /> : <FileText className="h-3 w-3 mr-1" />}
                  {copied === 'dev' ? 'Copied' : 'Copy'}
                </Button>
              )}
              <ScrollArea className="flex-1 p-8">
                {devDoc ? (
                  <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:tracking-tight prose-headings:font-bold prose-p:text-muted-foreground prose-p:leading-relaxed prose-pre:bg-muted prose-pre:text-muted-foreground">
                    <Markdown>{devDoc.content}</Markdown>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center py-20">
                    <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                      <FileText className="text-muted-foreground w-8 h-8 opacity-40" />
                    </div>
                    <p className="text-muted-foreground font-medium">No documentation generated yet.</p>
                    <p className="text-xs text-muted-foreground/60 mt-1">Click "Regenerate All" to build your project specs.</p>
                  </div>
                )}
              </ScrollArea>
              {devDoc && (
                <CardFooter className="py-3 px-6 bg-muted/30 border-t border-border/50 text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                  Last synced: {format(devDoc.lastSync.toDate(), 'MMM d, HH:mm')}
                </CardFooter>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </motion.div>
  );
}

function AgentManagement({ project, configs }: { project: Project, configs: AgentConfig[] }) {
  return (
    <motion.div 
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="p-6 md:p-10 max-w-5xl mx-auto w-full"
    >
      <div className="mb-10">
        <h2 className="text-3xl font-bold tracking-tight mb-1">Agent Configuration</h2>
        <p className="text-muted-foreground">Fine-tune the AI agents that power your feature generation.</p>
      </div>

      <div className="space-y-6">
        <Accordion className="w-full space-y-4">
          {configs.map(config => (
            <AgentCard key={config.id} project={project} config={config} />
          ))}
        </Accordion>
      </div>
    </motion.div>
  );
}

function AgentCard({ project, config }: { project: Project, config: AgentConfig }) {
  const [enabled, setEnabled] = useState(config.enabled);
  const [prompt, setPrompt] = useState(config.systemPrompt);
  const [model, setModel] = useState(config.model);
  const [temp, setTemp] = useState(config.temperature);
  const [maxTokens, setMaxTokens] = useState(config.maxTokens);
  const [topP, setTopP] = useState(config.topP);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const save = async () => {
    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await updateDoc(doc(db, `projects/${project.id}/agentConfigs/${config.id}`), {
        enabled,
        systemPrompt: prompt,
        model,
        temperature: temp,
        maxTokens,
        topP
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}/agentConfigs/${config.id}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AccordionItem value={config.id} className="border border-border/50 rounded-2xl bg-card px-6 overflow-hidden shadow-sm hover:shadow-md transition-shadow">
      <AccordionTrigger className="hover:no-underline py-6">
        <div className="flex items-center gap-4 text-left">
          <div className="w-10 h-10 bg-primary/5 rounded-xl flex items-center justify-center group-data-[state=open]:bg-primary group-data-[state=open]:text-primary-foreground transition-colors">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-lg leading-none mb-1">{config.name}</h4>
            <Badge variant="secondary" className="text-[10px] font-bold uppercase tracking-wider h-5">
              {config.agentType.replace('-', ' ')}
            </Badge>
          </div>
        </div>
      </AccordionTrigger>
      <AccordionContent className="pb-8 pt-2">
        <div className="grid gap-8">
          <div className="grid gap-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">System Prompt</label>
              <div className="flex items-center gap-2">
                {saveSuccess && (
                  <motion.span 
                    initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
                    className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider"
                  >
                    Saved Successfully
                  </motion.span>
                )}
                <Button 
                  variant={saveSuccess ? "outline" : "default"} 
                  size="sm" 
                  onClick={save} 
                  disabled={isSaving}
                  className="h-8 text-[10px] rounded-lg min-w-[100px]"
                >
                  {isSaving ? 'Saving...' : saveSuccess ? <Check className="h-3 w-3" /> : 'Save Changes'}
                </Button>
              </div>
            </div>
            <textarea 
              value={prompt} 
              onChange={e => setPrompt(e.target.value)}
              className="flex min-h-[150px] w-full rounded-xl border border-input bg-muted/30 px-4 py-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition-all hover:bg-muted/50"
            />
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="grid gap-3">
              <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Model</label>
              <Input 
                value={model} 
                onChange={e => setModel(e.target.value)}
                className="rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors"
              />
            </div>
            <div className="grid gap-3">
              <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex justify-between">
                <span>Temperature</span>
                <span className="text-primary font-mono">{temp.toFixed(1)}</span>
              </label>
              <input 
                type="range" min="0" max="2" step="0.1" 
                value={temp} 
                onChange={e => setTemp(Number(e.target.value))}
                className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="grid gap-3">
              <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Max Tokens</label>
              <Input 
                type="number"
                value={maxTokens} 
                onChange={e => setMaxTokens(Number(e.target.value))}
                className="rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors"
              />
            </div>
            <div className="grid gap-3">
              <label className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex justify-between">
                <span>Top P</span>
                <span className="text-primary font-mono">{topP.toFixed(2)}</span>
              </label>
              <input 
                type="range" min="0" max="1" step="0.05" 
                value={topP} 
                onChange={e => setTopP(Number(e.target.value))}
                className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
              />
            </div>
          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
