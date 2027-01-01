import { QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { Route, Routes } from 'react-router'
import { createQueryClient } from '../lib/queryClient'
import { Layout } from './Layout'
import { FamilyPage } from './pages/FamilyPage'
import { GoalsPage } from './pages/GoalsPage'
import { IftarPage } from './pages/IftarPage'
import { InstallPage } from './pages/InstallPage'
import { JoinPage } from './pages/JoinPage'
import { MonthPage } from './pages/MonthPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SettingsPage } from './pages/SettingsPage'
import { SharedGoalPage } from './pages/SharedGoalPage'
import { ShoppingPage } from './pages/ShoppingPage'
import { TodayPage } from './pages/TodayPage'

export function App() {
  const [queryClient] = useState(createQueryClient)

  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<TodayPage />} />
          <Route path="mois" element={<MonthPage />} />
          <Route path="famille" element={<FamilyPage />} />
          <Route path="iftar" element={<IftarPage />} />
          <Route path="courses" element={<ShoppingPage />} />
          <Route path="objectif-commun" element={<SharedGoalPage />} />
          <Route path="objectifs" element={<GoalsPage />} />
          <Route path="reglages" element={<SettingsPage />} />
          <Route path="installer" element={<InstallPage />} />
          <Route path="rejoindre" element={<JoinPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  )
}
