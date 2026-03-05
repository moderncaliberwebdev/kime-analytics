import { useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts'
import './App.css'

const EXCLUDED_LOCATIONS = new Set(['Sacramento - 34th Street', 'Elk Grove'])

const formatNumber = (value) => new Intl.NumberFormat('en-US').format(value)

const monthSortValue = (label) => {
  const cleaned = label.replace(/\s+/g, ' ').trim()
  const normalized = cleaned.replace(/^(\w+)\s+(\d{4})(\s+Calls)?$/i, '$1 1, $2')
  const parsed = Date.parse(normalized)
  return Number.isNaN(parsed) ? 0 : parsed
}

const toNumber = (value) => {
  const parsed = Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? null : parsed
}

function App() {
  const [rows, setRows] = useState([])
  const [monthColumns, setMonthColumns] = useState([])
  const [selectedMonth, setSelectedMonth] = useState('')
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 640)

  useEffect(() => {
    fetch('/kime-metrics.csv')
      .then((response) => response.text())
      .then((text) => {
        const { data } = Papa.parse(text, {
          header: true,
          skipEmptyLines: true,
        })

        const headers = data.length ? Object.keys(data[0]) : []
        const locationKey = headers[0]
        const months = headers.slice(1).filter(Boolean)

        const cleanedRows = data
          .map((row) => {
            const location = (row[locationKey] ?? '').trim()
            if (!location || EXCLUDED_LOCATIONS.has(location)) {
              return null
            }

            const values = Object.fromEntries(
              months.map((month) => [month, toNumber(row[month])])
            )

            return {
              location,
              values,
            }
          })
          .filter(Boolean)

        const sortedMonths = [...months].sort(
          (a, b) => monthSortValue(a) - monthSortValue(b)
        )

        setRows(cleanedRows)
        setMonthColumns(sortedMonths)
      })
  }, [])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 640px)')
    const handleViewport = (event) => setIsMobile(event.matches)
    mediaQuery.addEventListener('change', handleViewport)
    return () => mediaQuery.removeEventListener('change', handleViewport)
  }, [])

  const monthlyTotals = useMemo(
    () =>
      monthColumns.map((month) => ({
        month,
        calls: rows.reduce((sum, row) => sum + (row.values[month] ?? 0), 0),
      })),
    [monthColumns, rows]
  )

  const defaultSelectedMonth = useMemo(() => {
    if (!monthlyTotals.length) return ''
    const latestWithData = [...monthlyTotals].reverse().find((item) => item.calls > 0)
    return latestWithData?.month || monthlyTotals[monthlyTotals.length - 1].month
  }, [monthlyTotals])

  const activeSelectedMonth = selectedMonth || defaultSelectedMonth

  const selectedMonthIndex = monthColumns.indexOf(activeSelectedMonth)
  const selectedMonthCalls =
    selectedMonthIndex >= 0 ? monthlyTotals[selectedMonthIndex]?.calls ?? 0 : 0

  const previousMonthName = selectedMonthIndex > 0 ? monthColumns[selectedMonthIndex - 1] : 'Previous'
  const previousMonthCalls =
    selectedMonthIndex > 0 ? monthlyTotals[selectedMonthIndex - 1]?.calls ?? 0 : 0

  const campaignStartIndex = useMemo(() => {
    for (let i = 0; i < monthlyTotals.length; i += 1) {
      if (monthlyTotals[i].calls > 0) return i
    }
    return -1
  }, [monthlyTotals])

  const campaignStartCalls =
    campaignStartIndex >= 0 ? monthlyTotals[campaignStartIndex].calls : 0

  const monthOverMonth = previousMonthCalls
    ? ((selectedMonthCalls - previousMonthCalls) / previousMonthCalls) * 100
    : 0

  const growthSinceStart = selectedMonthCalls - campaignStartCalls
  const growthSinceStartPercent = campaignStartCalls
    ? (growthSinceStart / campaignStartCalls) * 100
    : 0

  const campaignToDateCalls = useMemo(
    () => monthlyTotals.reduce((sum, item) => sum + item.calls, 0),
    [monthlyTotals]
  )

  const locationPerformance = useMemo(
    () =>
      rows
        .map((row) => {
          const selectedCalls = activeSelectedMonth ? row.values[activeSelectedMonth] ?? 0 : 0
          const previousCalls =
            selectedMonthIndex > 0 ? row.values[monthColumns[selectedMonthIndex - 1]] ?? 0 : 0

          return {
            location: row.location,
            selectedCalls,
            previousCalls,
            delta: selectedCalls - previousCalls,
          }
        })
        .sort((a, b) => b.selectedCalls - a.selectedCalls),
    [rows, activeSelectedMonth, selectedMonthIndex, monthColumns]
  )

  const bestLocation = locationPerformance.length ? locationPerformance[0] : null

  return (
    <main className="dashboard-shell">
      <section className="dashboard-header">
        <p className="eyebrow">KIME Performance Physical Therapy</p>
        <h1>GBP Call Analytics Dashboard</h1>
        <p className="subhead">
          Location-level Google Business Profile call performance across the full
          available timeline.
        </p>
      </section>

      <section className="panel month-picker-panel">
        <header>
          <h3>Selected Month</h3>
          <p>Choose one month to view that month&apos;s performance data.</p>
        </header>
        <div className="month-picker-row">
          <label htmlFor="month-select">Month</label>
          <select
            id="month-select"
            value={activeSelectedMonth}
            onChange={(event) => setSelectedMonth(event.target.value)}
          >
            {monthColumns.map((month) => (
              <option key={month} value={month}>
                {month}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="kpi-grid">
        <article className="kpi-card">
          <span>{activeSelectedMonth || 'Selected Month'} Calls</span>
          <h2>{formatNumber(selectedMonthCalls)}</h2>
        </article>
        <article className="kpi-card">
          <span>{previousMonthName} Calls</span>
          <h2>{formatNumber(previousMonthCalls)}</h2>
        </article>
        <article className="kpi-card">
          <span>MoM Change</span>
          <h2 className={monthOverMonth >= 0 ? 'positive' : 'negative'}>
            {monthOverMonth >= 0 ? '+' : ''}
            {monthOverMonth.toFixed(1)}%
          </h2>
        </article>
        <article className="kpi-card">
          <span>Campaign-to-Date Calls</span>
          <h2>{formatNumber(campaignToDateCalls)}</h2>
        </article>
        <article className="kpi-card">
          <span>Growth Since Campaign Start</span>
          <h2 className={growthSinceStart >= 0 ? 'positive' : 'negative'}>
            {growthSinceStart >= 0 ? '+' : ''}
            {formatNumber(growthSinceStart)}
          </h2>
          <small>
            {growthSinceStartPercent >= 0 ? '+' : ''}
            {growthSinceStartPercent.toFixed(1)}% vs campaign start
          </small>
        </article>
      </section>

      <section className="chart-grid">
        <article className="panel">
          <header>
            <h3>Monthly Call Trend (Full Timeline)</h3>
          </header>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTotals} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(42,42,42,0.12)" />
                <XAxis
                  dataKey="month"
                  tick={{ fill: 'rgb(42 42 42)', fontSize: isMobile ? 10 : 12 }}
                  angle={isMobile ? -40 : -25}
                  height={isMobile ? 85 : 65}
                  interval={isMobile ? 'preserveStartEnd' : 0}
                  textAnchor="end"
                />
                <YAxis tick={{ fill: 'rgb(42 42 42)', fontSize: isMobile ? 10 : 12 }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="calls"
                  stroke="#2A69F6"
                  strokeWidth={3}
                  dot={(props) => {
                    const isSelected = props.payload?.month === activeSelectedMonth
                    return (
                      <circle
                        cx={props.cx}
                        cy={props.cy}
                        r={isSelected ? 6 : 3}
                        fill={isSelected ? 'rgb(42 42 42)' : '#2A69F6'}
                      />
                    )
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="panel">
          <header>
            <h3>Calls by Location ({activeSelectedMonth || 'Selected Month'})</h3>
            {bestLocation && <p>Top location: {bestLocation.location}</p>}
          </header>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              {isMobile ? (
                <BarChart
                  data={locationPerformance}
                  layout="vertical"
                  margin={{ top: 8, right: 8, left: 20, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(42,42,42,0.12)" />
                  <XAxis type="number" tick={{ fill: 'rgb(42 42 42)', fontSize: 10 }} />
                  <YAxis
                    type="category"
                    dataKey="location"
                    tick={{ fill: 'rgb(42 42 42)', fontSize: 10 }}
                    width={120}
                  />
                  <Tooltip />
                  <Bar dataKey="selectedCalls" fill="#2A69F6" radius={[0, 6, 6, 0]} />
                </BarChart>
              ) : (
                <BarChart data={locationPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(42,42,42,0.12)" />
                  <XAxis
                    dataKey="location"
                    tick={{ fill: 'rgb(42 42 42)', fontSize: 12 }}
                    interval={0}
                    angle={-30}
                    height={80}
                    textAnchor="end"
                  />
                  <YAxis tick={{ fill: 'rgb(42 42 42)', fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="selectedCalls" fill="#2A69F6" radius={[6, 6, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <section className="panel table-panel">
        <header>
          <h3>Location Breakdown</h3>
          <p>
            Excludes Sacramento - 34th Street and Elk Grove as requested.
          </p>
        </header>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Location</th>
                <th>{activeSelectedMonth || 'Selected Month'}</th>
                <th>{previousMonthName}</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {locationPerformance.map((item) => (
                <tr key={item.location}>
                  <td>{item.location}</td>
                  <td>{formatNumber(item.selectedCalls)}</td>
                  <td>{formatNumber(item.previousCalls)}</td>
                  <td className={item.delta >= 0 ? 'positive' : 'negative'}>
                    {item.delta >= 0 ? '+' : ''}
                    {formatNumber(item.delta)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}

export default App
