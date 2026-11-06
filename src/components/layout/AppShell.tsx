import { Menu } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Outlet, useMatches } from 'react-router-dom'
import { toast, Toaster } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { NOMBRE_PRODUCTO, type Pantalla } from '@/navegacion/pantallas'
import { BarraLateral } from './BarraLateral'
import { BotonRestablecer, tomarAvisoPendiente } from './BotonRestablecer'
import { SelectorPerfil } from './SelectorPerfil'

export function AppShell() {
  const [menuAbierto, setMenuAbierto] = useState(false)
  const pantalla = usePantallaActual()

  useEffect(() => {
    document.title = pantalla ? `${pantalla.titulo} · ${NOMBRE_PRODUCTO}` : NOMBRE_PRODUCTO
  }, [pantalla])

  useEffect(() => {
    const aviso = tomarAvisoPendiente()
    if (aviso) toast.success(aviso)
  }, [])

  return (
    <div className="flex h-svh print:block print:h-auto">
      <aside className="hidden w-64 shrink-0 border-r lg:block print:hidden">
        <BarraLateral />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-card px-4 lg:px-6 print:hidden">
          <Sheet open={menuAbierto} onOpenChange={setMenuAbierto}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menú">
                <Menu className="size-5" aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 gap-0 p-0">
              <SheetTitle className="sr-only">Menú</SheetTitle>
              <SheetDescription className="sr-only">Pantallas disponibles para tu rol</SheetDescription>
              <BarraLateral alNavegar={() => setMenuAbierto(false)} />
            </SheetContent>
          </Sheet>

          <p className="min-w-0 truncate text-sm text-muted-foreground">
            {pantalla && (
              <>
                {pantalla.seccion}
                <span className="mx-1.5" aria-hidden>
                  /
                </span>
                <span className="font-medium text-foreground">{pantalla.titulo}</span>
              </>
            )}
          </p>

          <div className="ml-auto flex shrink-0 items-center gap-3">
            <Badge variant="outline" className="hidden font-normal text-muted-foreground sm:inline-flex">
              Mockup · datos de ejemplo
            </Badge>
            <BotonRestablecer />
            <SelectorPerfil />
          </div>
        </header>

        <main className="flex-1 overflow-y-auto print:overflow-visible">
          <div className={cn('mx-auto w-full p-4 lg:p-8 print:max-w-none print:p-0', pantalla?.anchoCompleto ? 'max-w-[1800px]' : 'max-w-6xl')}>
            <Outlet />
          </div>
        </main>
      </div>
      <Toaster position="bottom-right" closeButton toastOptions={{ duration: 6000 }} />
    </div>
  )
}

function usePantallaActual(): Pantalla | undefined {
  const matches = useMatches()
  for (let i = matches.length - 1; i >= 0; i--) {
    const handle = matches[i]?.handle as { pantalla?: Pantalla } | undefined
    if (handle?.pantalla) return handle.pantalla
  }
  return undefined
}
