import { Building2, FileText, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { EstadoBloque } from '@/components/comunes/Bloque'
import { Skeleton } from '@/components/ui/skeleton'
import { useConsulta } from '@/hooks/useConsulta'
import { rutaGerencia, ordenarComoArbol } from '@/lib/gerencias'
import { formatearEntero } from '@/lib/numeros'
import { DEFINICION_CAMPOS_BASE, ETIQUETAS_ROL, NOMBRES_TIPO_DE_DATO, ROLES, type Rol, type TipoAdministrado, type UsuarioAdministrado } from '@/modelo'
import { rutaDe } from '@/navegacion/destinos'
import { listarTodo, servicios } from '@/servicios'
import { useDatosComunes, useRecargarDatosComunes } from '@/sesion/datos-comunes'
import { useActor } from '@/sesion/sesion'

type Pestana = 'roles' | 'tipos' | 'gerencias'
const PESTANAS: { id: Pestana; etiqueta: string; icono: typeof ShieldCheck }[] = [
  { id: 'roles', etiqueta: 'Roles y usuarios', icono: ShieldCheck },
  { id: 'tipos', etiqueta: 'Tipos documentales y campos', icono: FileText },
  { id: 'gerencias', etiqueta: 'Estructura de gerencias', icono: Building2 },
]

/**
 * «Configuración del sistema»: roles y usuarios, tipos documentales con sus campos y la estructura de gerencias, en tres pestañas.
 * Es una vista de consulta que se suma a las pantallas de Configuración: los roles se cambian aquí mismo; los tipos y las
 * gerencias se editan en sus pantallas.
 */
export function PantallaConfiguracionSistema() {
  const [pestana, setPestana] = useState<Pestana>('roles')
  return (
    <div className="space-y-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Configuración del sistema
        </h1>
        <p className="text-sm text-muted-foreground">Administración central de roles, tipos documentales con campos obligatorios u opcionales y estructura de gerencias.</p>
      </div>

      <div role="tablist" aria-label="Secciones de configuración" className="flex w-fit flex-wrap gap-1 rounded-lg bg-muted p-1">
        {PESTANAS.map(({ id, etiqueta, icono: Icono }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pestana === id}
            onClick={() => setPestana(id)}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium ${pestana === id ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <Icono className="size-4" aria-hidden />
            {etiqueta}
          </button>
        ))}
      </div>

      {pestana === 'roles' && <RolesYUsuarios />}
      {pestana === 'tipos' && <TiposYCampos />}
      {pestana === 'gerencias' && <EstructuraDeGerencias />}
    </div>
  )
}

const Esqueleto = <Skeleton className="h-64 w-full rounded-xl" role="status" aria-label="Cargando" />

function RolesYUsuarios() {
  const actor = useActor()
  const { usuarios } = useDatosComunes()
  const recargar = useRecargarDatosComunes()
  const consulta = useConsulta(() => listarTodo(servicios.usuariosAdministrados), 'configuracion-roles')

  async function cambiar(usuario: UsuarioAdministrado, rol: Rol) {
    try {
      await servicios.usuariosAdministrados.actualizar(usuario.id, { rol, accesos: usuario.accesos }, actor)
      toast.success(`${usuario.nombre}: ahora es ${ETIQUETAS_ROL[rol]}.`)
      recargar()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el rol.')
    }
    consulta.reintentar()
  }

  return (
    <section className="rounded-xl border bg-card" aria-label="Asignación de roles">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <h2 className="text-lg font-semibold">Asignación de roles corporativos</h2>
          <p className="text-sm text-muted-foreground">Control de acceso para Administrador, Colaborador y Auxiliar.</p>
        </div>
        <Link to={rutaDe({ pantallaId: 'seguridad' })} className="text-sm font-medium text-primary underline underline-offset-2">
          Crear o editar usuarios en Seguridad
        </Link>
      </div>
      <EstadoBloque consulta={consulta} esqueleto={Esqueleto}>
        {(lista) => (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  {['Persona', 'Gerencia', 'Estación de trabajo', 'Rol asignado'].map((t) => (
                    <th key={t} scope="col" className="px-5 py-2.5">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.filter((u) => u.activo).map((u) => (
                  <tr key={u.id} className="border-b last:border-0">
                    <td className="px-5 py-3">
                      <span className="block font-medium">{u.nombre}</span>
                      <span className="text-xs text-muted-foreground">{u.llave}</span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs">{u.gerenciaPrincipal}</td>
                    <td className="px-5 py-3 text-muted-foreground">{usuarios.find((x) => x.id === u.id)?.area ?? '—'}</td>
                    <td className="px-5 py-3">
                      <select
                        aria-label={`Rol de ${u.nombre}`}
                        className="h-9 rounded-md border bg-background px-2 text-sm"
                        value={u.rol}
                        onChange={(e) => void cambiar(u, e.target.value as Rol)}
                      >
                        {ROLES.map((rol) => (
                          <option key={rol} value={rol}>
                            {ETIQUETAS_ROL[rol]}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </EstadoBloque>
    </section>
  )
}

function TiposYCampos() {
  const { gerencias } = useDatosComunes()
  const [elegido, setElegido] = useState<string | null>(null)
  const consulta = useConsulta(async () => {
    const [tipos, campos] = await Promise.all([listarTodo(servicios.tiposAdministrados), listarTodo(servicios.campos)])
    return { tipos, campos }
  }, 'configuracion-tipos')

  return (
    <EstadoBloque consulta={consulta} esqueleto={Esqueleto}>
      {({ tipos, campos }) => {
        const tipo: TipoAdministrado | undefined = tipos.find((t) => t.id === elegido) ?? tipos[0]
        const filas = tipo
          ? [
              ...tipo.camposBase.map((b) => ({ nombre: b.etiqueta ?? DEFINICION_CAMPOS_BASE[b.campo].etiqueta, tipo: 'Dato fijo', obligatorio: b.obligatorio })),
              ...tipo.campos.map((c) => {
                const campo = campos.find((x) => x.id === c.campoId)
                return { nombre: campo?.nombre ?? c.campoId, tipo: campo ? NOMBRES_TIPO_DE_DATO[campo.tipoDato] : '—', obligatorio: c.obligatorio }
              }),
            ]
          : []
        return (
          <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
            <section className="rounded-xl border bg-card" aria-label="Tipos documentales">
              <h2 className="p-4 text-base font-semibold">Tipos documentales</h2>
              <ul className="max-h-[32rem] divide-y overflow-y-auto border-t">
                {tipos.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      aria-current={t.id === tipo?.id}
                      onClick={() => setElegido(t.id)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left ${t.id === tipo?.id ? 'bg-primary/10' : 'hover:bg-muted/50'}`}
                    >
                      <span className="min-w-0">
                        <span className={`block text-sm font-medium ${t.id === tipo?.id ? 'text-primary' : ''}`}>{t.nombre}</span>
                        <span className="block truncate font-mono text-xs text-muted-foreground">{t.gerenciaIds.map((id) => gerencias.find((g) => g.id === id)?.codigo ?? id).join(' · ')}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">{t.cantidadCampos} campos</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-xl border bg-card" aria-label="Campos del tipo">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-mono text-xs text-primary">
                    Retención {tipo?.tiempoAI ?? 0} / {tipo?.tiempoAC ?? 0} / {tipo?.tiempoCE ?? 0} {tipo?.unidad}
                  </p>
                  <h2 className="text-base font-semibold">Campos configurados: {tipo?.nombre}</h2>
                </div>
                <Link to={rutaDe({ pantallaId: 'tipos-documentales' })} className="text-sm font-medium text-primary underline underline-offset-2">
                  Editar en Tipos documentales
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                      {['Nombre del campo', 'Tipo de dato', 'Regla en el formulario'].map((t) => (
                        <th key={t} scope="col" className="px-4 py-2.5">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((f, i) => (
                      <tr key={`${f.nombre}-${i}`} className="border-b last:border-0">
                        <td className="px-4 py-2.5">{f.nombre}</td>
                        <td className="px-4 py-2.5 text-muted-foreground">{f.tipo}</td>
                        <td className={`px-4 py-2.5 ${f.obligatorio ? 'font-medium text-primary' : 'text-muted-foreground'}`}>{f.obligatorio ? 'Obligatorio' : 'Opcional'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )
      }}
    </EstadoBloque>
  )
}

function EstructuraDeGerencias() {
  const { gerencias } = useDatosComunes()
  const consulta = useConsulta(() => listarTodo(servicios.documentos), 'configuracion-gerencias')
  const arbol = useMemo(() => ordenarComoArbol(gerencias), [gerencias])
  const conteo = useMemo(() => {
    const cuenta = new Map<string, number>()
    for (const d of consulta.datos ?? []) if (d.estado === 'publicado') cuenta.set(d.gerenciaId, (cuenta.get(d.gerenciaId) ?? 0) + 1)
    return cuenta
  }, [consulta.datos])

  return (
    <section className="rounded-xl border bg-card" aria-label="Estructura de gerencias">
      <div className="p-5">
        <h2 className="text-lg font-semibold">Estructura de gerencias propietarias</h2>
        <p className="text-sm text-muted-foreground">Catálogo jerárquico de {gerencias.length} gerencias habilitadas como propietarias de documentación.</p>
      </div>
      <EstadoBloque consulta={consulta} esqueleto={Esqueleto}>
        {() => (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th scope="col" className="px-5 py-2.5">Sigla oficial</th>
                  <th scope="col" className="px-5 py-2.5">Dependencia superior</th>
                  <th scope="col" className="px-5 py-2.5">Nivel</th>
                  <th scope="col" className="px-5 py-2.5 text-right">Docs. archivados</th>
                </tr>
              </thead>
              <tbody>
                {arbol.map((g) => (
                  <tr key={g.id} className="border-b last:border-0">
                    <td className="px-5 py-2.5 font-mono text-xs font-semibold text-primary" style={{ paddingLeft: `${1.25 + (g.nivel - 1) * 1}rem` }}>
                      {g.nivel > 1 && <span className="mr-1 text-muted-foreground" aria-hidden>└</span>}
                      {rutaGerencia(g.id, gerencias)}
                    </td>
                    <td className="px-5 py-2.5 font-mono text-xs text-muted-foreground">{g.padreId ? rutaGerencia(g.padreId, gerencias) : 'Raíz corporativa'}</td>
                    <td className="px-5 py-2.5 text-muted-foreground">Nivel {g.nivel}</td>
                    <td className="px-5 py-2.5 text-right font-mono tabular-nums">{formatearEntero(conteo.get(g.id) ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </EstadoBloque>
    </section>
  )
}
