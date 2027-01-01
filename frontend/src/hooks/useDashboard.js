import { useState, useEffect } from 'react';
import { tasksAPI, dealsAPI, contactsAPI, activitiesAPI, propertiesAPI } from '../utils/api';

export const useDashboard = () => {
  const [stats, setStats] = useState({
    totalContacts: 0,
    totalDeals: 0,
    totalDealValue: 0,
    portfolio: null,
    pendingTasks: 0,
    overdueTasks: 0,
    dueSoonTasks: 0,
  });
  const [recentTasks, setRecentTasks] = useState([]);
  const [recentContacts, setRecentContacts] = useState([]);
  const [recentDeals, setRecentDeals] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);
  const [pipelineStats, setPipelineStats] = useState([]);
  const [loading, setLoading] = useState({
    stats: true,
    tasks: true,
    contacts: true,
    deals: true,
    activities: true,
    pipeline: true
  });

  useEffect(() => {
    let cancelled = false;

    // Each group of requests fills in its own part of the page as soon as it
    // answers, and a failure in one group leaves the others alone. A number is
    // only shown once it is known: the loading flag for a group clears in the
    // same update that stores its data.
    const load = async (flags, request, apply) => {
      try {
        const response = await request();
        if (!cancelled) apply(response);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        if (!cancelled) {
          setLoading((prev) => ({ ...prev, ...Object.fromEntries(flags.map((flag) => [flag, false])) }));
        }
      }
    };
    const mergeStats = (values) => setStats((prev) => ({ ...prev, ...values }));

    load(['stats'],
      () => Promise.all([contactsAPI.getAll({ limit: 1 }), propertiesAPI.getSummary()]),
      ([contactsResponse, summaryResponse]) => mergeStats({
        totalContacts: contactsResponse.pagination?.totalCount || 0,
        portfolio: summaryResponse.summary || null,
      }));

    load(['pipeline'], () => dealsAPI.getPipeline(), (pipelineResponse) => {
      mergeStats({
        totalDeals: pipelineResponse.stats?.totalDeals || 0,
        totalDealValue: pipelineResponse.stats?.totalValue || 0,
      });
      setPipelineStats(pipelineResponse.pipeline || []);
    });

    load(['tasks'], () => tasksAPI.getDashboard(), (tasksResponse) => {
      mergeStats({
        pendingTasks: tasksResponse.stats?.pending || 0,
        overdueTasks: tasksResponse.stats?.overdue || 0,
        dueSoonTasks: tasksResponse.stats?.dueSoon || 0,
      });
      setRecentTasks(tasksResponse.recentTasks || []);
    });

    load(['contacts'], () => contactsAPI.getAll({ limit: 5, sort: 'createdAt', order: 'desc' }),
      (response) => setRecentContacts(response.contacts || []));
    load(['deals'], () => dealsAPI.getAll({ limit: 5, sort: 'createdAt', order: 'desc' }),
      (response) => setRecentDeals(response.deals || []));
    load(['activities'], () => activitiesAPI.getAll({ limit: 5 }),
      (response) => setRecentActivities(response.activities || []));

    return () => {
      cancelled = true;
    };
  }, []);

  return {
    stats,
    recentTasks,
    recentContacts,
    recentDeals,
    recentActivities,
    pipelineStats,
    loading
  };
};