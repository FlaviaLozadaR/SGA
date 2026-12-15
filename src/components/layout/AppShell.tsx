import { Menu } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { toast, Toaster } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { migasDeLaPantalla, NOMBRE_PRODUCTO } from '@/navegacion/pantallas'
import { usePantallaActual } from '@/navegacion/usePantallaActual'
import { BarraLateral } from './BarraLateral'
import { BotonRestablecer, tomarAvisoPendiente } from './BotonRestablecer'

/** Las pantallas con el ancho del diseño de referencia, cada una con su margen de arriba y abajo. */
const PANTALLAS_ANCHAS: Record<string, string> = {
  inicio: 'lg:py-8',
  'entrega-documental': 'lg:py-6',
  'busqueda-repositorio': 'lg:py-4',
  'detalle-documento-entrega': 'lg:py-8',
  'archivo-final': 'lg:py-8',
  etiqueta: 'lg:py-6',
  indicadores: 'lg:py-8',
  cajas: 'lg:py-8',
  // Las opciones de «Configuración» tienen el mismo ancho que Cajas y Etiquetas.
  seguridad: 'lg:py-8',
  'tipos-documentales': 'lg:py-8',
  'catalogo-campos': 'lg:py-8',
  permisos: 'lg:py-8',
  categorias: 'lg:py-8',
  'carpetas-de-proceso': 'lg:py-8',
  gerencias: 'lg:py-8',
}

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
    <div className="flex h-svh overflow-hidden print:block print:h-auto print:overflow-visible">
      <aside className="hidden w-60 shrink-0 border-r lg:block print:hidden">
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
                SGA
                {(pantalla.id === 'detalle-documento-entrega' ? ['Entrega documental'] : migasDeLaPantalla(pantalla)).map((miga, i, todas) => (
                  <span key={miga}>
                    <span className="mx-1.5" aria-hidden>
                      /
                    </span>
                    <span className={i === todas.length - 1 ? 'font-medium text-foreground' : undefined}>{miga}</span>
                  </span>
                ))}
              </>
            )}
          </p>

          <div className="ml-auto flex shrink-0 items-center gap-3">
            <Badge variant="outline" className="hidden font-normal text-muted-foreground sm:inline-flex">
              Mockup · datos de ejemplo
            </Badge>
            <BotonRestablecer />
          </div>
        </header>

        <main className="relative min-w-0 flex-1 overflow-y-auto print:overflow-visible">
          <div
            className={cn(
              'mx-auto w-full p-4 print:max-w-none print:p-0',
              // «Nuevo documento» usa todo el ancho: lleva la lista de documentos, el formulario y el estado.
              pantalla?.id === 'nuevo-documento'
                ? 'max-w-none lg:px-8 lg:py-8'
                : PANTALLAS_ANCHAS[pantalla?.id ?? '']
                ? ['max-w-[85rem] lg:px-8', PANTALLAS_ANCHAS[pantalla?.id ?? '']]
                : pantalla?.anchoCompleto
                  ? 'max-w-[1800px] lg:p-8'
                  : 'max-w-6xl lg:p-8',
            )}
          >
            <Outlet />
          </div>
        </main>
      </div>
      <Toaster position="bottom-right" closeButton toastOptions={{ duration: 6000 }} />
    </div>
  )
}

