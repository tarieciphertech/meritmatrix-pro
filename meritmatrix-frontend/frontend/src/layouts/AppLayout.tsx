// Authenticated application shell: role-aware sidebar navigation and school selector.
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useSchool } from '../lib/school-context';
import { api } from '../lib/api';
import { Input } from '../components/ui';

const navPermission: Record<string, string> = {
  '/schools': 'schools.read', '/school-configuration': 'schools.configure',
  '/teaching-assignments': 'class_subjects.read', '/timetable': 'class_subjects.read',
  '/attendance': 'attendance.read', '/students': 'students.read', '/guardians': 'guardians.read',
  '/staff': 'staff.read', '/school-positions': 'staff.update', '/enrollments': 'enrollments.read', '/academic-setup': 'classes.read',
  '/assessments': 'assessments.read', '/fees': 'fees.read', '/report-cards': 'assessments.read',
  '/audit-logs': 'audit_logs.read',
};
const navItems = [
  {to:'/',label:'Dashboard',end:true},{to:'/schools',label:'Schools'},
  {to:'/school-configuration',label:'School Configuration'},{to:'/school-calendar',label:'School Calendar'},
  {to:'/teaching-assignments',label:'Teaching Assignments'},{to:'/timetable',label:'My Timetable'},
  {to:'/attendance',label:'Attendance'},{to:'/students',label:'Students'},{to:'/guardians',label:'Guardians'},
  {to:'/guardian-portal',label:'Guardian Portal'},{to:'/staff',label:'Staff'},{to:'/school-positions',label:'School Positions'},{to:'/enrollments',label:'Enrollments'},
  {to:'/academic-setup',label:'Academic Setup'},{to:'/assessments',label:'Assessments & Results'},
  {to:'/fees',label:'Fees & Payments'},{to:'/report-cards',label:'Report Cards'},{to:'/audit-logs',label:'Audit History'},
];
function navClasses({isActive}:{isActive:boolean}){return `block rounded-md px-3 py-2 text-sm font-medium transition-colors ${isActive?'bg-indigo-50 text-indigo-700':'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`;}
export default function AppLayout(){
  const {user,logout}=useAuth();const isGuardian=(user?.roles??[]).some(r=>['GUARDIAN','PARENT'].includes(r.name));
  const isSuperAdmin=(user?.roles??[]).some(r=>r.name==='SUPER_ADMIN');const isTeacher=(user?.roles??[]).some(r=>r.name==='TEACHER');
  const isAuditAdmin=(user?.roles??[]).some(r=>['SUPER_ADMIN','SCHOOL_ADMIN'].includes(r.name));
  const {schools,selectedSchool,selectSchool,searchSchools}=useSchool();const navigate=useNavigate();const [mobileOpen,setMobileOpen]=useState(false);const [schoolQuery,setSchoolQuery]=useState('');const [schoolResults,setSchoolResults]=useState<{id:string;name:string}[]>([]);const [schoolSearchOpen,setSchoolSearchOpen]=useState(false);
  const isSchoolStaff=(user?.roles??[]).some(r=>r.name==='SCHOOL_STAFF');
  useEffect(()=>{
    if(isGuardian||(!isSuperAdmin&&schools.length<=1)){setSchoolResults([]);return;}
    let active=true;
    const timer=window.setTimeout(()=>{
      searchSchools(schoolQuery)
        .then(items=>{if(active)setSchoolResults(items);})
        .catch(()=>{if(active)setSchoolResults([]);});
    },250);
    return ()=>{active=false;window.clearTimeout(timer);};
  },[isGuardian,isSuperAdmin,schools.length,schoolQuery,searchSchools]);
  const [positionPermissions,setPositionPermissions]=useState<string[]>([]);
  useEffect(()=>{
    if(!isSchoolStaff||!selectedSchool){setPositionPermissions([]);return;}
    let active=true;
    api.get<{position_codes:string[];permission_names:string[]}>('/api/v1/school-positions/me',{school_id:selectedSchool.id})
      .then(result=>{if(active)setPositionPermissions(result.permission_names);})
      .catch(()=>{if(active)setPositionPermissions([]);});
    return ()=>{active=false;};
  },[isSchoolStaff,selectedSchool?.id]);
  async function handleLogout(){await logout();navigate('/login');}
  const allowed=isGuardian?navItems.filter(i=>i.to==='/guardian-portal'):isSchoolStaff?navItems.filter(i=>i.to==='/'||positionPermissions.includes(navPermission[i.to]??'')):isTeacher?navItems.filter(i=>['/','/students','/attendance','/assessments','/report-cards','/timetable'].includes(i.to)):navItems.filter(i=>i.to!=='/audit-logs'||isAuditAdmin);
  const sidebar=<nav aria-label="Main navigation" className="min-h-0 flex-1 overflow-y-auto overscroll-contain space-y-1 px-3 py-4">{allowed.map(item=><NavLink key={item.to} to={item.to} end={item.end} className={navClasses} onClick={()=>setMobileOpen(false)}>{item.label}</NavLink>)}</nav>;
  return <div className="h-dvh min-h-0 overflow-hidden bg-slate-50/85 backdrop-blur-sm lg:bg-slate-50/75">
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white/92 backdrop-blur-md lg:flex"><div className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 px-4"><div className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-600 text-sm font-bold text-white">M</div><span className="text-sm font-semibold text-slate-900">MeritMatrix Pro</span></div>{sidebar}</aside>
    {mobileOpen&&<div className="fixed inset-0 z-40 lg:hidden"><div className="fixed inset-0 bg-slate-900/50" onClick={()=>setMobileOpen(false)}/><aside className="fixed inset-y-0 left-0 flex h-full w-60 flex-col bg-white shadow-xl"><div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4"><span className="text-sm font-semibold text-slate-900">MeritMatrix Pro</span><button type="button" className="rounded-md p-1 text-slate-400" onClick={()=>setMobileOpen(false)} aria-label="Close menu">✕</button></div>{sidebar}</aside></div>}
    <div className="flex h-full min-h-0 min-w-0 flex-col lg:pl-60"><header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/92 px-4 backdrop-blur-md"><div className="flex items-center gap-3"><button type="button" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={()=>setMobileOpen(true)} aria-label="Open menu">☰</button>{!isGuardian&&(isSuperAdmin||schools.length>1)&&<div className="relative flex items-center gap-2"><span className="hidden text-xs font-medium uppercase tracking-wide text-slate-400 sm:inline">School</span><div className="relative"><Input aria-label="Search schools" role="combobox" aria-expanded={schoolSearchOpen} aria-controls="school-search-results" placeholder={selectedSchool?.name??'Search schools…'} value={schoolQuery} onFocus={()=>setSchoolSearchOpen(true)} onChange={e=>{setSchoolQuery(e.target.value);setSchoolSearchOpen(true);}} onKeyDown={e=>{if(e.key==='Escape')setSchoolSearchOpen(false);}} className="!w-48 sm:!w-64" /><span className="pointer-events-none absolute right-3 top-2.5 text-xs text-slate-400">⌕</span>{schoolSearchOpen&&<div id="school-search-results" role="listbox" className="absolute right-0 z-50 mt-1 max-h-72 w-64 overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg">{schoolResults.length===0?<p className="px-3 py-2 text-xs text-slate-500">No matching schools</p>:schoolResults.map(s=><button key={s.id} type="button" role="option" aria-selected={selectedSchool?.id===s.id} onClick={()=>{selectSchool(s.id);setSchoolQuery('');setSchoolSearchOpen(false);}} className={`block w-full px-3 py-2 text-left text-sm hover:bg-indigo-50 ${selectedSchool?.id===s.id?'bg-indigo-50 font-semibold text-indigo-700':'text-slate-700'}`}>{s.name}</button>)}</div>}</div></div>}</div><div className="flex items-center gap-3">{user&&<div className="hidden text-right sm:block"><p className="text-sm font-medium text-slate-800">{user.first_name} {user.last_name}</p><p className="text-xs text-slate-500">{user.roles.map(r=>r.name).join(', ')||'No roles'}</p></div>}<button type="button" onClick={handleLogout} className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 ring-1 ring-inset ring-slate-300 hover:bg-slate-50">Sign out</button></div></header><main id="main-content" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"><Outlet/></main></div>
  </div>;
}
