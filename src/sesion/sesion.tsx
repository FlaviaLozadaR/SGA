import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Actor, Id, Rol, Usuario } from '@/modelo'
import { convertirRol } from '@/modelo/permisos'
import { useDatosComunes } from './datos-comunes'

const CLAVE_ALMACEN = 'archivo-digital.sesion'

export interface Sesion {
  usuario: Usuario
  rol: Rol
  /** Cambia de perfil de demostración. En producción vendrá del inicio de sesión. */
  cambiarPerfil: (usuarioId: Id, rol: Rol) => void
}

const ContextoSesion = createContext<Sesion | null>(null)

function leerPerfilGuardado(): { usuarioId: Id; rol: Rol } | null {
  try {
    const guardado = localStorage.getItem(CLAVE_ALMACEN)
    return guardado ? (JSON.parse(guardado) as { usuarioId: Id; rol: Rol }) : null
  } catch {
    return null
  }
}

function resolverPerfilInicial(usuarios: Usuario[]): { usuario: Usuario; rol: Rol } {
  const leido = leerPerfilGuardado()
  // Un perfil guardado con los roles de antes se convierte al rol de hoy.
  const guardado = leido ? { usuarioId: leido.usuarioId, rol: convertirRol(leido.rol) } : null
  const activos = usuarios.filter((u) => u.activo)
  const usuario = activos.find((u) => u.id === guardado?.usuarioId)
  if (usuario && guardado && usuario.roles.includes(guardado.rol)) return { usuario, rol: guardado.rol }

  const porDefecto = activos.find((u) => u.roles.includes('colaborador')) ?? activos[0]
  if (!porDefecto) throw new Error('Los datos de ejemplo no tienen usuarios')
  return { usuario: porDefecto, rol: porDefecto.roles[0] as Rol }
}

export function SesionProvider({ children }: { children: ReactNode }) {
  const { usuarios } = useDatosComunes()
  const [perfil, setPerfil] = useState(() => resolverPerfilInicial(usuarios))

  const cambiarPerfil = useCallback(
    (usuarioId: Id, rol: Rol) => {
      const usuario = usuarios.find((u) => u.id === usuarioId)
      if (!usuario || !usuario.roles.includes(rol)) return
      setPerfil({ usuario, rol })
      try {
        localStorage.setItem(CLAVE_ALMACEN, JSON.stringify({ usuarioId, rol }))
      } catch {
        // Sin almacenamiento disponible, el perfil dura hasta recargar.
      }
    },
    [usuarios],
  )

  const valor = useMemo(() => ({ ...perfil, cambiarPerfil }), [perfil, cambiarPerfil])
  return <ContextoSesion.Provider value={valor}>{children}</ContextoSesion.Provider>
}

export function useSesion(): Sesion {
  const contexto = useContext(ContextoSesion)
  if (!contexto) throw new Error('useSesion debe usarse dentro de SesionProvider')
  return contexto
}

/** Quién hace las acciones que se envían a los repositorios. */
export function useActor(): Actor {
  const { usuario, rol } = useSesion()
  // Se lee del catálogo para que designar un reemplazo se vea al instante, sin cambiar de perfil.
  const { usuarios } = useDatosComunes()
  const esReemplazo = usuarios.find((u) => u.id === usuario.id)?.reemplazoDeAsignacion === true
  return useMemo(() => ({ usuarioId: usuario.id, rol, esReemplazo }), [usuario.id, rol, esReemplazo])
}
