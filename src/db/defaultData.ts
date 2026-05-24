import type { LibraryExercise } from '../types';

export const DEFAULT_LIBRARY_EXERCISES: Omit<LibraryExercise, 'id'>[] = [
  // Peito
  { name: 'Supino Reto', muscleGroup: 'chest', type: 'strength', description: 'Deite no banco reto, segure a barra com pegada maior que a largura dos ombros e desça até o peito.', equipment: 'Barra + Banco', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Supino Inclinado', muscleGroup: 'chest', type: 'strength', description: 'Banco inclinado entre 30-45 graus. Trabalha a parte superior do peitoral.', equipment: 'Barra/Halteres + Banco inclinado', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Crossover', muscleGroup: 'chest', type: 'strength', description: 'Em pé entre os cabos, puxe os cabos cruzando na frente do corpo.', equipment: 'Cabo', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Flexão de Braços', muscleGroup: 'chest', type: 'strength', description: 'Posição de prancha, desça o peito até próximo ao chão e empurre.', equipment: 'Peso Corporal', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  // Costas
  { name: 'Puxada na Frente', muscleGroup: 'back', type: 'strength', description: 'Sentado, puxe a barra para a frente até o peito, ativando o grande dorsal.', equipment: 'Máquina', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Remada Curvada', muscleGroup: 'back', type: 'strength', description: 'Levemente inclinado, puxe a barra em direção ao abdômen.', equipment: 'Barra', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Remada Unilateral', muscleGroup: 'back', type: 'strength', description: 'Apoie um joelho no banco, puxe o haltere em direção ao quadril.', equipment: 'Haltere + Banco', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Pull-up (Barra Fixa)', muscleGroup: 'back', type: 'strength', description: 'Pendurado na barra, puxe o corpo até o queixo ultrapassar a barra.', equipment: 'Barra Fixa', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  // Ombros
  { name: 'Desenvolvimento com Halteres', muscleGroup: 'shoulders', type: 'strength', description: 'Sentado ou em pé, empurre os halteres acima da cabeça.', equipment: 'Halteres', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Elevação Lateral', muscleGroup: 'shoulders', type: 'strength', description: 'Em pé, eleve os halteres lateralmente até a altura dos ombros.', equipment: 'Halteres', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Elevação Frontal', muscleGroup: 'shoulders', type: 'strength', description: 'Em pé, eleve os halteres ou barra à frente até a altura dos ombros.', equipment: 'Halteres/Barra', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  // Bíceps
  { name: 'Rosca Direta', muscleGroup: 'biceps', type: 'strength', description: 'Em pé, segure a barra com pegada supinada e flexione os cotovelos.', equipment: 'Barra', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Rosca Alternada', muscleGroup: 'biceps', type: 'strength', description: 'Em pé, flexione um haltere de cada vez, girando o punho ao subir.', equipment: 'Halteres', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Rosca Martelo', muscleGroup: 'biceps', type: 'strength', description: 'Pegada neutra (polegares para cima), flexione os cotovelos.', equipment: 'Halteres', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  // Tríceps
  { name: 'Tríceps Pulley', muscleGroup: 'triceps', type: 'strength', description: 'Na polia alta, empurre o cabo para baixo mantendo cotovelos junto ao corpo.', equipment: 'Cabo', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Tríceps Testa', muscleGroup: 'triceps', type: 'strength', description: 'Deitado, abaixe a barra em direção à testa e estenda os cotovelos.', equipment: 'Barra EZ + Banco', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Mergulho (Paralelas)', muscleGroup: 'triceps', type: 'strength', description: 'Nas paralelas, desça o corpo flexionando os cotovelos e empurre de volta.', equipment: 'Paralelas', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  // Pernas
  { name: 'Agachamento Livre', muscleGroup: 'quadriceps', type: 'strength', description: 'Com a barra nos ombros, desça como se fosse sentar em uma cadeira.', equipment: 'Barra + Rack', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Leg Press', muscleGroup: 'quadriceps', type: 'strength', description: 'Sentado na máquina, empurre a plataforma com os pés.', equipment: 'Máquina Leg Press', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Cadeira Extensora', muscleGroup: 'quadriceps', type: 'strength', description: 'Sentado, estenda os joelhos contra a resistência da máquina.', equipment: 'Máquina', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Mesa Flexora', muscleGroup: 'hamstrings', type: 'strength', description: 'Deitado de bruços, flexione os joelhos contra a resistência.', equipment: 'Máquina', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Stiff', muscleGroup: 'hamstrings', type: 'strength', description: 'Em pé, desça a barra mantendo as pernas quase estendidas e costas retas.', equipment: 'Barra', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Elevação de Gêmeos', muscleGroup: 'calves', type: 'strength', description: 'Em pé, eleve os calcanhares o máximo possível, contraindo a panturrilha.', equipment: 'Máquina/Peso Corporal', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  // Glúteos
  { name: 'Hip Thrust', muscleGroup: 'glutes', type: 'strength', description: 'Apoiado no banco, empurre o quadril para cima com a barra no colo.', equipment: 'Barra + Banco', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Avanço', muscleGroup: 'glutes', type: 'strength', description: 'Passo à frente, desça o joelho traseiro próximo ao chão.', equipment: 'Halteres/Barra', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  // Core
  { name: 'Prancha', muscleGroup: 'core', type: 'strength', description: 'Apoio nos antebraços e pontas dos pés, mantenha o corpo reto.', equipment: 'Peso Corporal', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Crunch Abdominal', muscleGroup: 'core', type: 'strength', description: 'Deitado, eleve apenas os ombros contraindo o abdômen.', equipment: 'Peso Corporal', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  // Cardio
  { name: 'Esteira', muscleGroup: 'full_body', type: 'running', description: 'Corrida ou caminhada na esteira. Ajuste velocidade e inclinação.', equipment: 'Esteira', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Bicicleta Ergométrica', muscleGroup: 'full_body', type: 'cardio', description: 'Pedalada em ritmo constante ou intervalado.', equipment: 'Bicicleta Ergométrica', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Elíptico', muscleGroup: 'full_body', type: 'cardio', description: 'Movimento elíptico de baixo impacto.', equipment: 'Elíptico', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Polichinelo', muscleGroup: 'full_body', type: 'warmup', description: 'Pule abrindo braços e pernas simultaneamente.', equipment: 'Peso Corporal', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
  { name: 'Corda (Jump Rope)', muscleGroup: 'full_body', type: 'cardio', description: 'Pule a corda mantendo o ritmo.', equipment: 'Corda', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
];
