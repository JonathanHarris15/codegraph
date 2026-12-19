// codegraph: tooling
import { join } from 'node:path'
import { BrowserWindow, Menu, app, shell, ipcMain } from 'electron'
import { useFolder as useAgentsFolder } from '../modules/agents/index.js'
import { useFolder as useAnnotationsFolder } from '../modules/annotations/index.js'
import { useFolder as useArrangementsFolder } from '../modules/arrangements/index.js'
import { useFolder as useCardTypesFolder } from '../modules/card-types/index.js'
import { askAt as askGithubAt, useFolder as useGithubFolder, useKeystore } from '../modules/github/index.js'
import { useFolder as useInstructionsFolder } from '../modules/instructions/index.js'
import { openFirebaseCloud, openFolderCloud, useCloud } from '../modules/cloud/index.js'
import { appFolder, appVersion, bringOldFiles, cloudFolder, devRendererUrl, firebaseSettings, githubAddress, githubHost, keystore, mcpServerFile, sayWhereMcpIs, windowFolder } from '../modules/machine/index.js'
import { useFolder as useMembersFolder } from '../modules/members/index.js'
import { useMirrors } from '../modules/repo/index.js'
import { signInAgain } from '../modules/session/index.js'
import { useFolder as useSyncFolder, useHeard } from '../modules/sync/index.js'
import { useFolder as useProjectsFolder } from '../modules/projects/index.js'
import { useFolder as useSketchesFolder } from '../modules/sketches/index.js'
import { openBridge } from './bridge.js'

/** Hands each module the one outside thing it needs: where this computer
 *  keeps its files, and the keystore to lock the GitHub token away in. */
const wireModules = async (): Promise<void> => {
  const home = await appFolder()
  bringOldFiles(await windowFolder(), home)
  // The plugin's launcher starts whatever MCP this says, so it is always this app's (ADR 0037).
  sayWhereMcpIs(home, await mcpServerFile(), await appVersion())
  useProjectsFolder(home)
  useSketchesFolder(home)
  useAgentsFolder(home)
  useAnnotationsFolder(home)
  useArrangementsFolder(home)
  useCardTypesFolder(home)
  useInstructionsFolder(home)
  useGithubFolder(home)
  useMembersFolder(home)
  useSyncFolder(home)
  useMirrors(home, githubHost() || undefined)
  if (githubAddress()) askGithubAt(githubAddress())

  // The online side: a folder standing in for it when one is named, Firebase
  // otherwise, and with neither the app runs on this computer alone.
  const standIn = cloudFolder()
  const firebase = firebaseSettings()
  if (standIn) useCloud(openFolderCloud(standIn))
  else if (firebase) useCloud(openFirebaseCloud(firebase))

  const locked = await keystore()
  if (locked) useKeystore(locked)
}

const openWindow = (): void => {
  const window = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 720,
    minHeight: 520,
    show: false,
    backgroundColor: '#11131a',
    title: 'codegraph',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.mjs'),
      sandbox: false,
    },
  })

  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const server = devRendererUrl()
  if (server) void window.loadURL(server)
  else void window.loadFile(join(import.meta.dirname, '../renderer/index.html'))
}

/** No stock File / Edit / View bar: the app has its own tools, and the
 *  stock bar's keys zoom the whole window and catch Alt. A Mac keeps the
 *  app and Edit menus, without which copy and paste in a text box stop. */
const quietMenu = (): void => {
  Menu.setApplicationMenu(
    process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }]) : null,
  )
}

// The installed app is called Codegraph, but the window's own files stay where
// they have always been, under codegraph-desktop. Codegraph's files are kept
// apart, where the MCP looks too (ADR 0026). A folder named on the command
// line, as in tests, wins.
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', join(app.getPath('appData'), 'codegraph-desktop'))

// One copy to a folder of files. A second, opened again or left running from
// an older build, would keep its own sketch in hand and write it over the
// first's, so it brings the open one forward and goes.
const first = app.requestSingleInstanceLock()
if (!first) app.quit()
app.on('second-instance', () => {
  const window = BrowserWindow.getAllWindows()[0]
  if (!window) return openWindow()
  if (window.isMinimized()) window.restore()
  window.focus()
})

if (first) void app.whenReady().then(async () => {
  quietMenu()
  await wireModules()
  openBridge(ipcMain)
  useHeard((what) => {
    for (const window of BrowserWindow.getAllWindows()) window.webContents.send('cloud:changed', what)
  })
  void signInAgain()
  openWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
