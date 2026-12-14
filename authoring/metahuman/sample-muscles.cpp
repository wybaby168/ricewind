// Read a locally assembled MetaHuman rig. All intermediate pose files stay with the UE project.
#include <type_traits>
#include <riglogic/RigLogic.h>
#include <algorithm>
#include <array>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
#include <stdexcept>
using namespace rl4;
namespace fs = std::filesystem;
int main(int argc, char**argv) {
 if(argc!=3)return 1;
 const fs::path dir=argv[2];
 fs::create_directories(dir);
 auto input=makeScoped<FileStream>(argv[1],FileStream::AccessMode::Read,FileStream::OpenMode::Binary);
 auto r=makeScoped<BinaryStreamReader>(input.get(),DataLayer::All);
 r->read();if(!sc::Status::isOk())return 2;
 Configuration cfg;
 cfg.calculationType=CalculationType::Scalar;cfg.floatingPointType=FloatingPointType::Float;
 auto rig=makeScoped<RigLogic>(r.get(),cfg);
 auto pose=makeScoped<RigInstance>(rig.get());
 pose->setLOD(0);
 const auto joints=r->getJointCount();
 const auto skin=r->getVertexPositionCount(0);
 const auto neutral=rig->getNeutralJointValues();
 if(neutral.size()!=9*joints || skin!=24049 || int(r->getRotationUnit())!=0) return 3;
 std::ofstream bind(dir/"bind.txt"),weight(dir/"weights.txt");
 bind.precision(10);weight.precision(10);
 for(int i=0;i<joints;++i){
  bind<<r->getJointParentIndex(i);
  for(int j=0;j<9;++j)bind<<' '<<neutral[9*i+j];
  bind<<' '<<r->getJointName(i).c_str()<<'\n';
 }
 for(unsigned i=0;i<skin;++i){
  auto w=r->getSkinWeightsValues(0,i);
  auto indices=r->getSkinWeightsJointIndices(0,i);
  for(size_t k=0;k<w.size();++k)weight<<i<<' '<<indices[k]<<' '<<w[k]<<'\n';
 }
 using Inputs=std::vector<std::pair<std::string,float>>;
 auto sample=[&](std::string name,Inputs controls){
  auto raw=pose->getRawControlValues();
  std::fill(raw.begin(),raw.end(),0.f);
  int set=0;
  for(int i=0;i<r->getRawControlCount();++i){
   std::string key=r->getRawControlName(i).c_str();
   for(auto& c:controls)for(auto side:{"L","R"}){
    if(key=="CTRL_expressions."+c.first+side){raw[i]=c.second;++set;}
   }
  }
  if(set!=2*controls.size())throw std::runtime_error("Missing control");
  rig->calculate(pose.get());
  auto j=pose->getJointOutputs(),b=pose->getBlendShapeOutputs();
  if(j.size()!=neutral.size())throw std::runtime_error("Joint channels");
  std::ofstream jointsFile(dir/(name+".joints")),shapeFile(dir/(name+".morph"));
  jointsFile.precision(10);shapeFile.precision(10);
  for(int i=0;i<joints;++i)for(int k=0;k<9;++k)jointsFile<<j[i*9+k]<<(k==8?'\n':' ');
  std::vector<std::array<float,3>> d(skin);
  int active=0;
  for(int k=0;k<r->getBlendShapeTargetCount(0);++k){
   float value=b[r->getBlendShapeChannelIndex(0,k)];
   if(std::abs(value)<1.e-7f) continue;
   ++active;
   auto indices=r->getBlendShapeTargetVertexIndices(0,k);
   const auto x=r->getBlendShapeTargetDeltaXs(0,k),y=r->getBlendShapeTargetDeltaYs(0,k),z=r->getBlendShapeTargetDeltaZs(0,k);
   for(size_t c=0;c<indices.size();++c){
    auto& dest=d.at(indices[c]);
    dest[0]+=value*x[c];dest[1]+=value*y[c];dest[2]+=value*z[c];
   }
  }
  for(auto& p:d)shapeFile<<p[0]<<' '<<p[1]<<' '<<p[2]<<'\n';
  std::cout<<name<<" raw "<<set<<" correctives "<<active<<" joints "<<joints<<" vertices "<<skin<<"\n";
 };
 sample("reference",{});
 sample("cheek",{{"eyeCheekRaise",.31f},{"mouthCornerPull",.35f}});
 sample("brow",{{"browRaiseIn",.30f},{"browRaiseOuter",.41f}});
 sample("breath",{{"noseNostrilDilate",.46f}});
}
