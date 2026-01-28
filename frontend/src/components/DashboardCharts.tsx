
import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line, Cell } from 'recharts';
import { ModuleId, DataRow } from '../types';

interface ChartsProps {
  moduleId: ModuleId;
  data: DataRow[];
}

const DashboardCharts: React.FC<ChartsProps> = ({ moduleId, data }) => {
  if (moduleId === ModuleId.TAX_COMPARISON) {
    const chartData = data.slice(0, 10);
    return (
      <div className="h-[400px] w-full bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-6">Comparativo: Carga Atual vs IBS/CBS</h3>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="categoria" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
            <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
            <Tooltip 
              contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
              cursor={{ fill: '#f8fafc' }}
            />
            <Legend verticalAlign="top" height={36}/>
            <Bar name="Carga Atual (%)" dataKey="carga_atual" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
            <Bar name="Carga IBS/CBS (%)" dataKey="carga_ibs_cbs" fill="#2c5282" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (moduleId === ModuleId.TRANSITION_RATES) {
    const chartData = data.sort((a, b) => Number(a.ano) - Number(b.ano));
    return (
      <div className="h-[400px] w-full bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <h3 className="text-lg font-bold text-slate-800 mb-6">Cronograma de Alíquotas 2027-2033</h3>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="ano" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
            <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
            <Tooltip 
              contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.1)' }}
            />
            <Legend verticalAlign="top" height={36}/>
            <Line name="Alíquota CBS" type="monotone" dataKey="cbs_taxa" stroke="#2c5282" strokeWidth={3} dot={{ r: 6, fill: '#2c5282' }} activeDot={{ r: 8 }} />
            <Line name="Alíquota IBS" type="monotone" dataKey="ibs_taxa" stroke="#d4af37" strokeWidth={3} dot={{ r: 6, fill: '#d4af37' }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return null;
};

export default DashboardCharts;
